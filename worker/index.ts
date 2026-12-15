import type { Env } from './types';
import { RequestError, checkRateLimit, jsonResponse } from './security';
import { requireLguScope } from './auth';
import { handleDirectMediaUpload, handleMediaGet, purgeExpiredVideos } from './media';
import {
  handleCreateTicket,
  handleCreateUploadToken,
  handlePublicConfig,
  handleTrackTicket,
} from './routes/public';
import {
  handleLguOverview,
  handleLguResolveTicket,
  handleLguTicketDetail,
  handleLguUpdateTicket,
  handleLguWorklist,
} from './routes/lgu';
import {
  handleAddAllowlist,
  handleDeleteAllowlist,
  handleLguMe,
  handleListAllowlist,
  handleListRoles,
  handleUpdateRole,
} from './routes/admin';

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;
    const ip = request.headers.get('CF-Connecting-IP') || 'local';

    try {
      // Media streaming from R2 (with HTTP Range support)
      if (path.startsWith('/media/') && request.method === 'GET') {
        const key = decodeURIComponent(path.slice('/media/'.length));
        return await handleMediaGet(request, env, key);
      }

      if (path.startsWith('/api/')) {
        await checkRateLimit(env.API_RATE_LIMITER, `ip:${ip}`);

        // Public endpoints
        if (path === '/api/public/config' && request.method === 'GET') {
          return await handlePublicConfig(env);
        }

        if (path === '/api/public/upload-token' && request.method === 'POST') {
          await checkRateLimit(env.FORM_RATE_LIMITER, `form:${ip}`);
          return await handleCreateUploadToken(request, env, ip);
        }

        if (path.startsWith('/api/public/media/upload/') && request.method === 'PUT') {
          const token = path.slice('/api/public/media/upload/'.length);
          return await handleDirectMediaUpload(request, env, token);
        }

        if (path === '/api/public/tickets' && request.method === 'POST') {
          await checkRateLimit(env.FORM_RATE_LIMITER, `form:${ip}`);
          return await handleCreateTicket(request, env, ip);
        }

        if (path.startsWith('/api/public/tickets/') && request.method === 'GET') {
          const ticketCode = decodeURIComponent(path.slice('/api/public/tickets/'.length));
          return await handleTrackTicket(env, ticketCode);
        }

        // Authenticated LGU endpoints
        if (path.startsWith('/api/lgu/')) {
          const scope = await requireLguScope(request, env);
          await checkRateLimit(env.USER_RATE_LIMITER, `user:${scope.userId}`);

          if (path === '/api/lgu/me' && request.method === 'GET') {
            return await handleLguMe(scope);
          }

          if (path === '/api/lgu/admin/users') {
            if (request.method === 'GET') return await handleListAllowlist(env, scope);
            if (request.method === 'POST') return await handleAddAllowlist(request, env, scope);
          }

          const deleteAllowMatch = /^\/api\/lgu\/admin\/users\/([^/]+)$/.exec(path);
          if (deleteAllowMatch && request.method === 'DELETE') {
            return await handleDeleteAllowlist(env, scope, deleteAllowMatch[1]);
          }

          if (path === '/api/lgu/admin/roles' && request.method === 'GET') {
            return await handleListRoles(env, scope);
          }

          const updateRoleMatch = /^\/api\/lgu\/admin\/roles\/([^/]+)$/.exec(path);
          if (updateRoleMatch && request.method === 'PATCH') {
            return await handleUpdateRole(request, env, scope, decodeURIComponent(updateRoleMatch[1]));
          }

          if (path === '/api/lgu/worklist' && request.method === 'GET') {
            return await handleLguWorklist(request, env, scope);
          }

          if (path === '/api/lgu/overview' && request.method === 'GET') {
            return await handleLguOverview(env, scope);
          }

          const ticketMatch = /^\/api\/lgu\/tickets\/([^/]+)$/.exec(path);
          if (ticketMatch) {
            const ticketId = decodeURIComponent(ticketMatch[1]);
            if (request.method === 'GET') return await handleLguTicketDetail(env, scope, ticketId);
            if (request.method === 'PATCH') return await handleLguUpdateTicket(request, env, scope, ticketId);
          }

          const resolveMatch = /^\/api\/lgu\/tickets\/([^/]+)\/resolve$/.exec(path);
          if (resolveMatch && request.method === 'POST') {
            const ticketId = decodeURIComponent(resolveMatch[1]);
            return await handleLguResolveTicket(request, env, scope, ticketId);
          }
        }

        return jsonResponse({ error: 'API endpoint not found.' }, 404);
      }

      // Static SPA assets fallback
      return await env.ASSETS.fetch(request);
    } catch (err) {
      if (err instanceof RequestError) {
        return jsonResponse({ error: err.message }, err.status);
      }
      console.error('Unhandled Worker error:', err);
      return jsonResponse({ error: 'Internal server error.' }, 500);
    }
  },

  async scheduled(_event: ScheduledEvent, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(
      purgeExpiredVideos(env).then((res) => {
        console.log('Scheduled video retention purge completed:', res);
      })
    );
  },
};

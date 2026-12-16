import { useEffect } from 'react';
import { X } from 'lucide-react';

interface ImageLightboxProps {
  src: string | null;
  caption?: string;
  onClose: () => void;
}

export function ImageLightbox({ src, caption, onClose }: ImageLightboxProps) {
  useEffect(() => {
    if (!src) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [src, onClose]);

  if (!src) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={caption || 'Image preview'}
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        background: 'rgba(15, 23, 42, 0.88)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem',
      }}
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close image preview"
        style={{
          position: 'fixed',
          top: '14px',
          right: '14px',
          width: '44px',
          height: '44px',
          borderRadius: '999px',
          border: '1px solid rgba(255,255,255,0.25)',
          background: 'rgba(15, 23, 42, 0.75)',
          color: '#FFFFFF',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: 'pointer',
        }}
      >
        <X size={22} />
      </button>

      <img
        src={src}
        alt={caption || 'Full preview'}
        onClick={(e) => e.stopPropagation()}
        style={{
          maxWidth: '94vw',
          maxHeight: '82vh',
          objectFit: 'contain',
          borderRadius: '8px',
          boxShadow: '0 20px 50px rgba(0,0,0,0.5)',
          background: '#0f172a',
        }}
      />

      {caption && (
        <div
          onClick={(e) => e.stopPropagation()}
          style={{
            marginTop: '0.75rem',
            color: '#F8FAFC',
            fontSize: '0.88rem',
            fontWeight: 600,
            textAlign: 'center',
          }}
        >
          {caption}
        </div>
      )}
    </div>
  );
}

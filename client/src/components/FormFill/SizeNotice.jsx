// SizeNotice.jsx - a small, non-blocking note under a file field when the chosen image or PDF is
// over the limit. It offers "Compress to fit". It does not cover the page or steal the keyboard
// focus; the form's normal size error comes back if the note is dismissed.
import { formatSize } from './compressFile.js';

// props: file, maxBytes, status ('ask' | 'working' | 'failed'), onCompress(), onDismiss()
export default function SizeNotice({ file, maxBytes, status, onCompress, onDismiss }) {
  return (
    <div role="status" className="size-notice">
      <p>
        {status === 'failed'
          ? `Could not make this file small enough for the ${formatSize(maxBytes)} limit. Please choose a smaller file.`
          : `This file (${formatSize(file.size)}) is bigger than the ${formatSize(maxBytes)} limit.`}
      </p>
      <div className="size-notice-actions">
        {status !== 'failed' && (
          <button type="button" className="btn btn-small" onClick={onCompress} disabled={status === 'working'}>
            {status === 'working' ? 'Compressing…' : 'Compress to fit'}
          </button>
        )}
        <button type="button" className="btn btn-small btn-quiet" onClick={onDismiss} disabled={status === 'working'}>Dismiss</button>
      </div>
    </div>
  );
}

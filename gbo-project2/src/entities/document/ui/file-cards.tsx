import type { RegistryFile } from '../model/types';
import { categories } from '../model/categories';
import { Icon, DueDate } from '@/shared/ui';
import { dateFormat, byteFormat } from '@/shared/lib/format';
export function FileCards({ files }: { files: RegistryFile[] }) {
  return (
    <div className="file-list">
      {files.map((file) => (
        <div className="file-card" key={file.id}>
          <a
            className="file-preview"
            href={`/files/${file.id}`}
            target="_blank"
            rel="noopener"
            aria-label={`Открыть ${file.name}`}
          >
            {file.mime.startsWith('image/') ? (
              <img src={`/files/${file.id}`} alt={file.name} loading="lazy" />
            ) : (
              <Icon name="file" />
            )}
          </a>
          <div className="file-info">
            <div className="file-name" title={file.name}>
              {file.name}
            </div>
            <p>
              {categories[file.category] || file.category} · {byteFormat(file.size)}
            </p>
            {file.expires && (
              <div>
                <DueDate value={file.expires} />
              </div>
            )}
            <div className="file-actions">
              <span className="muted small">{dateFormat(file.created_at)}</span>
              <a className="btn compact" href={`/files/${file.id}?download`} download>
                <Icon name="download" />
                Скачать
              </a>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

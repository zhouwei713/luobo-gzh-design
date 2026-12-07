import { Copy } from 'lucide-react';

import './platform-export.css';

import type { XArticleExport, XThreadExport } from '../../services/xExportService';

interface PlatformExportPanelProps {
  threadExport: XThreadExport | null;
  articleExport: XArticleExport | null;
  activePlatform: 'xThread' | 'xArticle';
  previewWidth: number;
  onCopyThreadAll: () => void;
  onCopyThreadPost: (content: string, index: number) => void;
  onCopyArticleTitle: () => void;
  onCopyArticleBody: () => void;
  onCopyArticleAll: () => void;
  onCopyArticleCodeBlock: (code: string, language: string, index: number) => void;
}

export function PlatformExportPanel({
  threadExport,
  articleExport,
  activePlatform,
  previewWidth,
  onCopyThreadAll,
  onCopyThreadPost,
  onCopyArticleTitle,
  onCopyArticleBody,
  onCopyArticleAll,
  onCopyArticleCodeBlock,
}: PlatformExportPanelProps) {
  if (activePlatform === 'xArticle') {
    if (!articleExport) return null;
    return (
      <div className="flex h-full min-h-0 flex-col">
        <div className="wb-x-export-toolbar" data-ui-surface>
          <div role="group" aria-label="复制 X Article" className="wb-x-export-actions">
            <button type="button" onClick={onCopyArticleTitle} className="wb-x-export-button">
              <Copy aria-hidden="true" size={13} /> 复制标题
            </button>
            <button type="button" onClick={onCopyArticleBody} className="wb-x-export-button">
              <Copy aria-hidden="true" size={13} /> 复制正文
            </button>
            <button type="button" onClick={onCopyArticleAll} className="wb-x-export-button is-primary">
              <Copy aria-hidden="true" size={13} /> 复制全文
            </button>
          </div>
          <p>公众号卡片展开为正文，表格按行显示。图片或代码若未带入，可在 X 编辑器中插入。</p>
        </div>

        <div className="wb-preview-scroll">
          <article className="wb-preview-frame wb-x-export-paper wb-x-article-paper" style={{ width: previewWidth }}>
            <header>
              <h2>{articleExport.title}</h2>
              <p>{articleExport.subtitle}</p>
            </header>
            <div
              className="wb-x-article-body"
              onClick={event => {
                if (!(event.target instanceof Element)) return;
                const button = event.target.closest<HTMLButtonElement>('button[data-copy-code]');
                if (!button) return;
                const index = Number(button.dataset.copyCode);
                const block = articleExport.codeBlocks[index];
                if (block) onCopyArticleCodeBlock(block.content, block.language, index + 1);
              }}
              dangerouslySetInnerHTML={{ __html: articleExport.bodyPreviewHtml }}
            />
          </article>
        </div>
      </div>
    );
  }

  if (!threadExport) return null;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="wb-x-export-toolbar" data-ui-surface>
        <button type="button" onClick={onCopyThreadAll} className="wb-x-export-button is-primary">
          <Copy aria-hidden="true" size={13} /> 复制全部 Thread
        </button>
        <p>共 {threadExport.posts.length} 条，按编号依次复制到 X 即可组成串帖。</p>
      </div>

      <div className="wb-preview-scroll">
        <section aria-label={threadExport.title} className="wb-preview-frame wb-x-export-paper wb-x-thread-paper">
          <ol>
            {threadExport.posts.map(post => {
              const bodyStart = post.content.indexOf('\n') + 1;
              return (
                <li key={post.id} className="wb-x-thread-post">
                  <div className="wb-x-thread-post-header">
                    <strong>{post.index}/{threadExport.posts.length}</strong>
                    <div className="wb-x-export-actions">
                      <span>{post.charCount} 字符</span>
                      <button
                        type="button"
                        onClick={() => onCopyThreadPost(post.content, post.index)}
                        className="wb-x-export-button"
                        aria-label={`复制第 ${post.index} 条`}
                      >
                        <Copy aria-hidden="true" size={13} /> 复制这条
                      </button>
                    </div>
                  </div>
                  <p>{post.content.slice(bodyStart)}</p>
                </li>
              );
            })}
          </ol>
        </section>
      </div>
    </div>
  );
}

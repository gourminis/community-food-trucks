import { useState, useEffect } from 'react';
import { siteCopyService, SiteCopyBlock, DEFAULT_SITE_COPY_BLOCKS } from '../services/siteCopyService';

export function useSiteCopy(copyKey: string, defaultFallback?: string) {
  const initialDefault = defaultFallback || DEFAULT_SITE_COPY_BLOCKS[copyKey]?.content || '';
  const [block, setBlock] = useState<SiteCopyBlock>(() => ({
    id: copyKey,
    section: 'general',
    label: copyKey,
    content: initialDefault,
  }));
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = siteCopyService.subscribeToCopyBlock(
      copyKey,
      (updatedBlock) => {
        setBlock(updatedBlock);
        setLoading(false);
      },
      initialDefault
    );
    return () => unsubscribe();
  }, [copyKey, initialDefault]);

  const updateCopy = async (newContent: string, extra?: Partial<SiteCopyBlock>) => {
    await siteCopyService.updateCopyBlock(copyKey, newContent, extra);
  };

  const rawContent =
    block.content && block.content !== copyKey ? block.content : initialDefault;
  let content = typeof rawContent === 'string' ? rawContent.replace(/\bChoie\b/g, 'Choice') : rawContent;
  if (
    typeof content === 'string' &&
    (copyKey === 'rfp.step3.budget_total.title' || copyKey === 'rfp.step3.budget_per_person.title')
  ) {
    content = content.replace(/^Option\s*[12]:?\s*/i, '');
  }

  return {
    content,
    block,
    updateCopy,
    loading,
  };
}

export default useSiteCopy;

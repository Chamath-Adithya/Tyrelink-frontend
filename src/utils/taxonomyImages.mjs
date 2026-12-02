/**
 * @template {{ id: string, image?: string }} T
 * @param {T[]} records
 * @param {{ id: string, image: string }[]} defaults
 * @param {Record<string, string[]>} previousImages
 * @returns {T[]}
 */
export function resolveTaxonomyImages(records, defaults, previousImages) {
  const defaultsById = new Map(defaults.map(({ id, image }) => [id, image]));
  return records.map(record => {
    const defaultImage = defaultsById.get(record.id);
    const image = typeof record.image === 'string' ? record.image.trim() : '';
    // Only replace built-in paths. Saved merchant URLs and uploads take priority.
    if (defaultImage && (!image || previousImages[record.id]?.includes(image))) {
      return { ...record, image: defaultImage };
    }
    return record;
  });
}

import { chunkCourseIds, COURSE_STATUS_CHUNK_SIZE } from '@/lib/course-status-chunks';

describe('chunkCourseIds', () => {
  it('splits nothing into nothing', () => {
    expect(chunkCourseIds([])).toEqual([]);
  });

  it('keeps fewer ids than one chunk in a single chunk', () => {
    expect(chunkCourseIds(['seilbruecke', 'theater'])).toEqual([['seilbruecke', 'theater']]);
  });

  it('fills the chunks and keeps the order, so every place that splits the ids asks the same keys', () => {
    const courseIds = Array.from(
      { length: COURSE_STATUS_CHUNK_SIZE + 1 },
      (_, index) => `block-${index}`,
    );

    const chunks = chunkCourseIds(courseIds);

    expect(chunks).toHaveLength(2);
    expect(chunks[0]).toHaveLength(COURSE_STATUS_CHUNK_SIZE);
    expect(chunks[1]).toEqual([`block-${COURSE_STATUS_CHUNK_SIZE}`]);
    expect(chunks.flat()).toEqual(courseIds);
  });
});

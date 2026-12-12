/**
 * Place mention parser: extracts @PlaceName from content, finds/creates place, returns cleaned content
 * Regex: /@([A-Za-z\s\-\.]+)/
 */

export interface ParseResult {
  placeId: string | null;
  placeName?: string;
  cleanedContent: string;
}

// Mock places repository — in production, inject actual PlacesRepository
// For now, we'll export a function that takes a places repo
export async function parseMentions(
  content: string,
  placesRepo: any
): Promise<ParseResult> {
  const mentionRegex = /@([A-Za-z\s\-\.]+)/;
  const match = content.match(mentionRegex);

  if (!match) {
    return {
      placeId: null,
      cleanedContent: content,
    };
  }

  const placeName = match[1].trim();
  if (!placeName) {
    return {
      placeId: null,
      cleanedContent: content,
    };
  }

  try {
    // Try to find exact case-insensitive match
    let place = await placesRepo.findByNameCaseInsensitive(placeName);

    // If not found, create it
    if (!place) {
      place = await placesRepo.create({
        name: placeName,
        type: 'user_created',
      });
    }

    // Replace mention with link in content (optional — for display)
    const cleanedContent = content.replace(
      mentionRegex,
      `[@${placeName}](#place/${place.id})`
    );

    return {
      placeId: place.id,
      placeName: place.name,
      cleanedContent,
    };
  } catch (err) {
    // If place lookup fails, return original content without place_id
    console.error('Place mention parse error:', err);
    return {
      placeId: null,
      placeName,
      cleanedContent: content,
    };
  }
}

export default { parseMentions };

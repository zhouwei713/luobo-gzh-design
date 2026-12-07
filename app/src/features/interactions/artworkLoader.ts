export type Artwork = { live: string; print: string };

let artworkImport: Promise<Record<string, Artwork>> | undefined;

export function loadArtwork(): Promise<Record<string, Artwork>> {
  artworkImport ??= import('./artwork.json')
    .then(module => module.default as Record<string, Artwork>)
    .catch(error => {
      artworkImport = undefined;
      throw error;
    });
  return artworkImport;
}

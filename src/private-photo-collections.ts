const assets = import.meta.glob<string>('../content/photos/*/private/album.mmphotos', {
  eager: true,
  import: 'default',
  query: '?no-inline&url',
})
export const collections = new Map(Object.entries(assets).map(([path, url]) => [
  path.split('/').at(-3)!, url,
]))

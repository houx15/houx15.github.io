export default class LabCatalogJson {
  data() {
    return {
      permalink: '/lab/catalog.json',
      eleventyExcludeFromCollections: true,
    };
  }
  render(data) {
    const { generatedAt, identity, items, prototypes } = data.labCatalog;
    return JSON.stringify({ generatedAt, identity, items, prototypes });
  }
}

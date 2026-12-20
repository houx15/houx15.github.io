export default class LabHouseJson {
  data() {
    return {
      permalink: '/lab/house-data.json',
      eleventyExcludeFromCollections: true,
    };
  }
  render(data) {
    return JSON.stringify(data.labHouse);
  }
}

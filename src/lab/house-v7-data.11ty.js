export default class HouseV7DataJson {
  data() {
    return {
      permalink: '/lab/house-v7-data.json',
      eleventyExcludeFromCollections: true,
    };
  }

  render({ labHouseV7 }) {
    return JSON.stringify(labHouseV7);
  }
}

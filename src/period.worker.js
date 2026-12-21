import { periodogram } from "./science.js";
self.onmessage = ({ data }) => {
  try {
    postMessage({
      id: data.id,
      result: periodogram(data.points, data.min, data.max),
    });
  } catch (e) {
    postMessage({ id: data.id, error: e.message });
  }
};

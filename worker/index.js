// Sites worker: serve the static Vite build from the assets binding.
export default {
  async fetch(request, env) {
    return env.ASSETS.fetch(request);
  },
};

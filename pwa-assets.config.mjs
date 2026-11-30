import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config'

// Generates PWA icons from the logo: run `npm run icons`. Output is committed in public/.
export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: {
    ...minimal2023Preset,
    maskable: { ...minimal2023Preset.maskable, resizeOptions: { background: '#5b3fd6' } },
    apple: { ...minimal2023Preset.apple, resizeOptions: { background: '#5b3fd6' } },
  },
  images: ['public/favicon.svg'],
})

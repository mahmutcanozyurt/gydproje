import { defineConfig } from 'vite';
import { resolve } from 'path';

export default defineConfig({
  server: {
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3000',
        changeOrigin: true,
        secure: false
      }
    }
  },
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        investor: resolve(__dirname, 'investor.html'),
        corporate: resolve(__dirname, 'corporate.html'),
        agency: resolve(__dirname, 'agency.html'),
        login: resolve(__dirname, 'corporate-login.html'),
        'hizmetler-arsa-ve-arazi': resolve(__dirname, 'hizmetler/arsa-ve-arazi.html'),
        'hizmetler-finansal-mentorluk': resolve(__dirname, 'hizmetler/finansal-mentorluk.html'),
        'hizmetler-franchise-aracilik': resolve(__dirname, 'hizmetler/franchise-aracilik.html'),
        'hizmetler-konut-ve-luks-konut': resolve(__dirname, 'hizmetler/konut-ve-luks-konut.html'),
        'hizmetler-proje-satis': resolve(__dirname, 'hizmetler/proje-satis.html'),
        'hizmetler-proje-ve-is-gelistirme': resolve(__dirname, 'hizmetler/proje-ve-is-gelistirme.html'),
        'hizmetler-sanayi-ve-uretim-tesisleri': resolve(__dirname, 'hizmetler/sanayi-ve-uretim-tesisleri.html'),
        'hizmetler-ticari-aracilik': resolve(__dirname, 'hizmetler/ticari-aracilik.html'),
        'hizmetler-turizm-ve-otel-yatirimlari': resolve(__dirname, 'hizmetler/turizm-ve-otel-yatirimlari.html')
      }
    }
  }
});

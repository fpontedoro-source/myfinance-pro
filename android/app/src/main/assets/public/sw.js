/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-b1bafff1'], (function (workbox) { 'use strict';

  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "pwa-maskable-512x512.png",
    "revision": "6225ab8bb481a738e459377d05be6ea4"
  }, {
    "url": "pwa-512x512.png",
    "revision": "6225ab8bb481a738e459377d05be6ea4"
  }, {
    "url": "pwa-192x192.png",
    "revision": "09326f837ffcbd8c7695b68ac7e4119a"
  }, {
    "url": "privacy-policy.html",
    "revision": "a60d4454b0ae3db07be3469aaa389be2"
  }, {
    "url": "myfinance-icon.jpg",
    "revision": "9fa67482285d767f00a8304e77ab9ae6"
  }, {
    "url": "manifest.webmanifest",
    "revision": "e5cd0170e1181ba76a7528072db7f5e8"
  }, {
    "url": "manifest.json",
    "revision": "66c88aebd9384d3e1522b25d6c143479"
  }, {
    "url": "index.html",
    "revision": "d4b5318771a778fcec93fcb3131a26b4"
  }, {
    "url": "icon.svg",
    "revision": "ba2d7f9b6f08297c90207ee432c1259f"
  }, {
    "url": "favicon.png",
    "revision": "2a7b46c25356cc20bb97918219f52da5"
  }, {
    "url": "favicon.ico",
    "revision": "6fe5e0428327eb82ef7be7f7c3700e6f"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "f055ea9076773d979862df57054c74cb"
  }, {
    "url": "assets/web-gG7hfTJ_.js",
    "revision": null
  }, {
    "url": "assets/web-V4A2VzFh.js",
    "revision": null
  }, {
    "url": "assets/web-O_wM8F96.js",
    "revision": null
  }, {
    "url": "assets/web-Duy---EV.js",
    "revision": null
  }, {
    "url": "assets/web-Dug2g4xj.js",
    "revision": null
  }, {
    "url": "assets/web-DO9lm4IM.js",
    "revision": null
  }, {
    "url": "assets/web-BNj61_gC.js",
    "revision": null
  }, {
    "url": "assets/web-B17H3yAT.js",
    "revision": null
  }, {
    "url": "assets/purify.es-Dqk5qvad.js",
    "revision": null
  }, {
    "url": "assets/index.es-CC34oxiZ.js",
    "revision": null
  }, {
    "url": "assets/index.es-03H14SQ_.js",
    "revision": null
  }, {
    "url": "assets/index-Du4x8p1H.js",
    "revision": null
  }, {
    "url": "assets/index-DATPbCTW.css",
    "revision": null
  }, {
    "url": "assets/index-Cm2wuwxR.js",
    "revision": null
  }, {
    "url": "assets/html2canvas-C0BXVKoG.js",
    "revision": null
  }, {
    "url": "assets/html2canvas-A7cgBFlq.js",
    "revision": null
  }, {
    "url": "pwa-192x192.png",
    "revision": "09326f837ffcbd8c7695b68ac7e4119a"
  }, {
    "url": "pwa-512x512.png",
    "revision": "6225ab8bb481a738e459377d05be6ea4"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "6225ab8bb481a738e459377d05be6ea4"
  }, {
    "url": "manifest.webmanifest",
    "revision": "e5cd0170e1181ba76a7528072db7f5e8"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("/index.html"), {
    denylist: [/^\/api/, /^\/privacy/, /^\/\.well-known/, /\.(?:png|jpe?g|svg|webp|gif|ico|pdf|zip|json|webmanifest|html|txt|xml|css|js)$/i]
  }));
  workbox.registerRoute(/^https:\/\/fonts\.googleapis\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "google-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/fonts\.gstatic\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "gstatic-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/\.(?:png|jpg|jpeg|svg|gif|webp|ico)$/i, new workbox.StaleWhileRevalidate({
    "cacheName": "images-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 50,
      maxAgeSeconds: 2592000
    })]
  }), 'GET');
  workbox.registerRoute(/\.(?:js|css)$/i, new workbox.StaleWhileRevalidate({
    "cacheName": "static-resources",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 40,
      maxAgeSeconds: 604800
    })]
  }), 'GET');
  workbox.registerRoute(/^.*(?:\/@vite\/|\/@fs\/|\/src\/|\/node_modules\/|\.tsx|\.ts).*$/i, new workbox.StaleWhileRevalidate({
    "cacheName": "vite-dev-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 300,
      maxAgeSeconds: 604800
    })]
  }), 'GET');

}));

# CodeShare

## Local test
    python3 -m http.server 8080
Open http://localhost:8080 in two tabs. (Do not open index.html by double-click.)

## Online (free, HTTPS zaroori hai)
Poora folder Netlify (drag and drop), Vercel, Cloudflare Pages ya GitHub Pages par upload karein.

## Launch se pehle
1. `YOUR-DOMAIN.com` ko index.html, robots.txt, sitemap.xml me apne domain se badlein.
2. js/app.js me `PREFIX` ko apni unique value dein.
3. Google Search Console me site verify karke sitemap submit karein.

## Android / iOS / Desktop app
- PWA: Chrome/Edge me "Install app"; iPhone/iPad Safari me Share > Add to Home Screen.
- Play Store: https://www.pwabuilder.com me apna URL dalein, Android package banega.
- App Store: PWABuilder ya Capacitor (Mac, Xcode, Apple Developer account chahiye).

## Mobile data / alag networks (zaroori setup)
1. https://dashboard.metered.ca/signup?tool=turnserver par free account banayein (20 GB/month free).
2. TURN credentials URL copy karke js/config.js me TURN_API_URL me paste karein.
3. Dobara upload karein. Note: public website par ye API key sabko dikh sakti hai, isliye usage check karte rahein.

## Limits
- Ek share me max 1 GB (js/app.js me MAX_TOTAL). Kam memory wale phone par isse kam bhi fail ho sakta hai.
- Relay (TURN) se gaya data aapke TURN quota me ginta hai.
- Sender ka page khula hona chahiye. Phone par screen lock ya app switch se transfer ruk sakta hai.
- Received files memory me rehti hain; phone par bahut badi files (kai sau MB) fail ho sakti hain.
- Signalling free PeerJS cloud server se hoti hai (uptime ki guarantee nahi). Zyada users ke liye
  apna PeerServer aur TURN server lagayein, aur js/app.js se pehle set karein:
      <script>window.PEER_OPTIONS = { host: 'your-server', port: 443, path: '/', secure: true };</script>

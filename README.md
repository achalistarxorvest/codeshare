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

## Alag networks (internet) aur bahut saare receivers
- Same WiFi zaroori nahi, bas dono devices par internet chahiye.
- Kuch mobile/office networks direct connection rokte hain. Pakke kaam ke liye apna TURN server
  (coturn ya koi hosted TURN service) js/app.js se pehle set karein:
      <script>window.PEER_OPTIONS = { config: { iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'turn:YOUR-TURN:3478', username: 'USER', credential: 'PASS' } ] } };</script>
- Har receiver ko data sender ke device se alag se jata hai, isliye zyada log = dheemi speed.

## Limits
- Sender ka page khula hona chahiye. Phone par screen lock ya app switch se transfer ruk sakta hai.
- Received files memory me rehti hain; phone par bahut badi files (kai sau MB) fail ho sakti hain.
- Signalling free PeerJS cloud server se hoti hai (uptime ki guarantee nahi). Zyada users ke liye
  apna PeerServer aur TURN server lagayein, aur js/app.js se pehle set karein:
      <script>window.PEER_OPTIONS = { host: 'your-server', port: 443, path: '/', secure: true };</script>

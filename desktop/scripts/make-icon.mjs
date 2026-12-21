/**
 * The app's icon: Pen Pen, the original icon (icon/penpen.png, 1024 px on a clear background; the page's tab
 * icon, public/img/icon.png, is a smaller copy of it). Run by Electron before the app is packed: it draws the
 * icons in a window that is never shown and writes build/icon.png, which electron-builder turns into the
 * .exe's icon, Pen Pen on his clear background.
 *
 * It writes the Android app's icon as well (android/): Pen Pen in the middle two thirds of the picture, since
 * a phone cuts its icons to a shape of its own and shows only that middle, on the black that
 * android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml puts behind him.
 *
 * And the Mac app's (build/icon-mac.png): Pen Pen in a black rounded square, the square a Mac's icons are,
 * with the clear edge around it that they have, at the 1024 px a Mac asks for.
 */
import { app, BrowserWindow } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PICTURE = path.join(HERE, '..', 'icon', 'penpen.png');
const OUT = { size: 256, out: path.join(HERE, '..', 'build', 'icon.png') };
// Apple's measure for a Mac icon: a rounded square of 824 px in the middle of 1024. Pen Pen stands a little
// in from the square's edge, as on the black square Launchpad gives the original icon.
const MAC = { size: 1024, square: { inset: 100, radius: 185 }, inset: 150, out: path.join(HERE, '..', 'build', 'icon-mac.png') };
// The middle two thirds: 288 of 432, 432 being the picture's size on the sharpest screens (108 dp at four
// pixels a dp)
const ANDROID = {
  size: 432,
  inset: 72,
  out: path.join(HERE, '..', '..', 'android', 'app', 'src', 'main', 'res', 'drawable-nodpi', 'ic_launcher_foreground.png'),
};

app.disableHardwareAcceleration();
app.whenReady().then(async () => {
  try {
    if (!fs.existsSync(PICTURE)) throw new Error(`No icon picture at ${PICTURE}.`);
    const win = new BrowserWindow({ show: false, webPreferences: { offscreen: true, webSecurity: false } });
    await win.loadURL('about:blank');
    // `inset`: Pen Pen is drawn that far in from the edge; `square`: a black rounded square behind him
    const draw = ({ size, inset = 0, square = null }) => win.webContents.executeJavaScript(`(async () => {
      const img = new Image();
      img.src = ${JSON.stringify(pathToFileURL(PICTURE).href)};
      await img.decode();
      const c = document.createElement('canvas');
      c.width = ${size};
      c.height = ${size};
      const g = c.getContext('2d');
      g.imageSmoothingQuality = 'high';
      const square = ${JSON.stringify(square)};
      if (square) {
        g.beginPath();
        g.roundRect(square.inset, square.inset, ${size} - 2 * square.inset, ${size} - 2 * square.inset, square.radius);
        g.fillStyle = '#000';
        g.fill();
      }
      g.drawImage(img, ${inset}, ${inset}, ${size - 2 * inset}, ${size - 2 * inset});
      return c.toDataURL('image/png');
    })()`);
    for (const icon of [OUT, ANDROID, MAC]) {
      const data = await draw(icon);
      fs.mkdirSync(path.dirname(icon.out), { recursive: true });
      fs.writeFileSync(icon.out, Buffer.from(data.split(',')[1], 'base64'));
      console.log(`[make-icon] ${icon.out}`);
    }
    app.exit(0);
  } catch (err) {
    console.error(`[make-icon] ${err.message}`);
    app.exit(1);
  }
});

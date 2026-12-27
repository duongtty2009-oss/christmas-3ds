
import {
  FilesetResolver,
  HandLandmarker
} from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14";

const W = 1000, H = 800, PI = Math.PI;

const canvas = document.querySelector("#scene");
const ctx = canvas.getContext("2d");
const video = document.querySelector("#camera");
const statusEl = document.querySelector("#status");
const cameraBtn = document.querySelector("#startCamera");
const soundBtn = document.querySelector("#soundButton");
const music = document.querySelector("#music");

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (v, t, s, dt) => v + (t - v) * (1 - Math.exp(-s * dt));
const rand = (a, b) => a + Math.random() * (b - a);

const heartPos = t => ({
  x: 500 + 16 * Math.sin(t) ** 3 * 10.5,
  y: 350 - (
    13 * Math.cos(t)
    - 5 * Math.cos(2 * t)
    - 2 * Math.cos(3 * t)
    - Math.cos(4 * t)
  ) * 10.5
});

let particles = [], snow = [], photos = [];

let treeProgress = 0;
let albumProgress = 0;
let heartProgress = 0;
let rotation = 0;

let treeOffsetX = 0;
let treeOffsetY = 0;

let handDetected = false;
let gesture = "NO_HAND";

let palmX = .5, palmY = .5;
let pinch = 1;
let indexX = .5, indexY = .5;

let heartMode = false;
let albumMode = false;

let pinchPrevious = false;
let selectedPhoto = -1;
let selectedZoom = 1;

let lastFrame = performance.now();
let elapsed = 0;

let landmarker = null;
let cameraReady = false;
let lastVideoTime = -1;


// ==============================
// KHỞI TẠO CÂY THÔNG VÀ ALBUM
// ==============================

function initScene() {
  for (let i = 0; i < 1800; i++) {
    const h = Math.random();
    const a = Math.random() * 2 * PI;
    const r = Math.sqrt(Math.random()) * h * 200;

    const theta = Math.random() * 2 * PI;
    const phi = Math.acos(rand(-1, 1));
    const q = Math.random();

    particles.push({
      x: Math.cos(a) * r,
      y: -270 + h * 540,
      z: Math.sin(a) * r,

      dx: Math.sin(phi) * Math.cos(theta),
      dy: Math.cos(phi),
      dz: Math.sin(phi) * Math.sin(theta),

      size: 1.1 + Math.random() * 2.3,
      phase: Math.random() * 2 * PI,

      color: q < .70
        ? [255, 190, 35]
        : q < .85
          ? [255, 65, 65]
          : [45, 240, 125]
    });
  }

  for (let i = 0; i < 150; i++) {
    snow.push({
      x: rand(100, 900),
      y: rand(140, 680),
      speed: rand(25, 90),
      size: rand(1, 3.5),
      sway: rand(10, 35),
      phase: Math.random() * 6.28
    });
  }

  for (let i = 0; i < 7; i++) {
    photos.push({
      x: 500,
      y: 400,
      targetX: rand(100, 900),
      targetY: rand(140, 680),
      phase: Math.random() * 6.28,
      speed: rand(.5, 1.2),
      width: 130,
      height: 105,
      image: new Image(),
      loaded: false,
      drawX: 500,
      drawY: 400
    });
  }

  photos.forEach((p, i) => {
    p.image.onload = () => p.loaded = true;
    p.image.src = `assets/photos/photo${i + 1}.jpg`;
  });
}

initScene();


// ==============================
// HÀM VẼ CƠ BẢN
// ==============================

function rgba(c, a = 1) {
  return `rgba(${c[0]},${c[1]},${c[2]},${clamp(a, 0, 1)})`;
}

function circle(x, y, r, color) {
  ctx.beginPath();
  ctx.arc(x, y, Math.max(.1, r), 0, 2 * PI);
  ctx.fillStyle = color;
  ctx.fill();
}

function line(points, color, width = 2, close = false) {
  if (!points.length) return;

  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);

  for (let i = 1; i < points.length; i++) {
    ctx.lineTo(points[i].x, points[i].y);
  }

  if (close) ctx.closePath();

  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function drawPhoto(p, x, y, w, h, highlight = false, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;

  ctx.shadowBlur = highlight ? 30 : 12;
  ctx.shadowColor = highlight ? "#ffdf75" : "#dcae48";

  ctx.fillStyle = "rgba(22,15,25,.95)";
  ctx.fillRect(x - w / 2, y - h / 2, w, h);

  ctx.shadowBlur = 0;

  ctx.strokeStyle = highlight
    ? "rgba(255,235,130,1)"
    : "rgba(230,175,55,1)";

  ctx.lineWidth = highlight ? 5 : 3;
  ctx.strokeRect(x - w / 2, y - h / 2, w, h);

  if (p.loaded) {
    const s = Math.min(
      (w - 12) / p.image.width,
      (h - 12) / p.image.height
    );

    const iw = p.image.width * s;
    const ih = p.image.height * s;

    ctx.drawImage(
      p.image,
      x - iw / 2,
      y - ih / 2,
      iw,
      ih
    );
  } else {
    ctx.fillStyle = "#33243b";
    ctx.fillRect(
      x - w / 2 + 6,
      y - h / 2 + 6,
      w - 12,
      h - 12
    );
  }

  ctx.restore();
}

function drawStar(x, y, r, color) {
  const pts = [];

  for (let i = 0; i < 10; i++) {
    const a = -PI / 2 + i * PI / 5;
    const rr = i % 2 ? r * .45 : r;

    pts.push({
      x: x + Math.cos(a) * rr,
      y: y + Math.sin(a) * rr
    });
  }

  ctx.save();
  ctx.shadowBlur = 30;
  ctx.shadowColor = color;
  ctx.fillStyle = color;

  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);

  pts.slice(1).forEach(p => ctx.lineTo(p.x, p.y));

  ctx.closePath();
  ctx.fill();
  ctx.restore();
}


// ==============================
// TRÁI TIM PHÁT SÁNG
// ==============================

function drawHeart() {
  const pulse = 1 + .045 * Math.sin(elapsed * 4);
  const scale = 13 * pulse;
  const pts = [];

  for (let i = 0; i < 180; i++) {
    const t = i / 179 * 2 * PI;

    pts.push({
      x: 500 + 16 * Math.sin(t) ** 3 * scale,
      y: 350 - (
        13 * Math.cos(t)
        - 5 * Math.cos(2 * t)
        - 2 * Math.cos(3 * t)
        - Math.cos(4 * t)
      ) * scale
    });
  }

  ctx.save();
  ctx.globalAlpha = heartProgress;

  // Quầng sáng lớn bên ngoài
  ctx.shadowBlur = 65;
  ctx.shadowColor = "#ff1493";
  line(pts, "rgba(255,30,150,.25)", 15, true);

  // Lớp sáng thứ hai
  ctx.shadowBlur = 40;
  ctx.shadowColor = "#ff4caa";
  line(pts, "rgba(255,70,170,.65)", 8, true);

  // Viền trái tim chính
  ctx.shadowBlur = 25;
  ctx.shadowColor = "#ffb6e1";
  line(pts, "rgba(255,150,210,1)", 3.5, true);

  // Các điểm sáng trên viền
  for (let i = 0; i < pts.length; i += 2) {
    const glow = 1.8 + Math.sin(elapsed * 5 + i) * .8;

    ctx.shadowBlur = 18;
    ctx.shadowColor = "#ffffff";

    circle(
      pts[i].x,
      pts[i].y,
      glow,
      "rgba(255,225,245,.95)"
    );
  }

  // Ánh sáng lấp lánh xung quanh trái tim
  for (let i = 0; i < 70; i++) {
    const t = i * 2.399 + elapsed * .25;
    const r = 95 + (i % 7) * 13;
    const x = 500 + Math.cos(t) * r;
    const y = 350 + Math.sin(t) * r;

    const size = 1.2 + Math.sin(elapsed * 4 + i) * .8;

    ctx.shadowBlur = 15;
    ctx.shadowColor = "#ffb6e1";

    circle(
      x,
      y,
      size,
      "rgba(255,190,235,.95)"
    );
  }

  // Chữ I LOVE YOU neon
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "bold 54px Arial";

  ctx.shadowBlur = 45;
  ctx.shadowColor = "#ff1493";
  ctx.fillStyle = "#ffb6df";
  ctx.fillText("I LOVE YOU", 500, 665);

  ctx.shadowBlur = 20;
  ctx.shadowColor = "#ffffff";
  ctx.fillStyle = "#ffffff";
  ctx.fillText("I LOVE YOU", 500, 665);

  // Đường sáng trang trí bên dưới chữ
  ctx.shadowBlur = 22;
  ctx.shadowColor = "#ff4caa";
  line(
    [{ x: 350, y: 710 }, { x: 650, y: 710 }],
    "rgba(255,130,200,.85)",
    2
  );

  ctx.restore();
}


// ==============================
// HIỆU ỨNG PHÓNG TO ẢNH
// ==============================

function drawSelectedPhoto() {
  if (selectedPhoto < 0 || !photos[selectedPhoto]) return;

  const p = photos[selectedPhoto];

  // Làm tối nền phía sau ảnh
  ctx.save();
  ctx.fillStyle = "rgba(0,0,0,.76)";
  ctx.fillRect(0, 0, W, H);

  // Quầng sáng quanh khung ảnh
  ctx.shadowBlur = 65;
  ctx.shadowColor = "#ffd76b";

  const w = 540;
  const h = 435;
  const x = 500;
  const y = 390;

  // Khung ảnh lớn
  ctx.fillStyle = "rgba(22,15,25,.98)";
  ctx.fillRect(x - w / 2, y - h / 2, w, h);

  ctx.shadowBlur = 0;

  ctx.strokeStyle = "#ffe28a";
  ctx.lineWidth = 7;
  ctx.strokeRect(x - w / 2, y - h / 2, w, h);

  if (p.loaded) {
    const s = Math.min(
      (w - 24) / p.image.width,
      (h - 24) / p.image.height
    );

    const iw = p.image.width * s;
    const ih = p.image.height * s;

    ctx.drawImage(
      p.image,
      x - iw / 2,
      y - ih / 2,
      iw,
      ih
    );
  }

  // Hướng dẫn đóng ảnh
  ctx.textAlign = "center";
  ctx.font = "20px Arial";
  ctx.fillStyle = "#fff0b5";
  ctx.shadowBlur = 15;
  ctx.shadowColor = "#ffcf58";

  ctx.fillText(
    "Nhấn ESC hoặc bấm ra ngoài ảnh để đóng",
    500,
    655
  );

  ctx.restore();
}

function closeSelectedPhoto() {
  selectedPhoto = -1;
  selectedZoom = 1;
}

function selectPhotoAt(x, y) {
  if (!albumMode || heartMode || albumProgress < .7) return;

  for (let i = photos.length - 1; i >= 0; i--) {
    const p = photos[i];

    if (
      Math.abs(x - p.drawX) < 85 &&
      Math.abs(y - p.drawY) < 70
    ) {
      selectedPhoto = i;
      selectedZoom = 1;
      return;
    }
  }
}


// Bấm chuột để mở ảnh lớn hoặc đóng ảnh
canvas.addEventListener("click", e => {
  const rect = canvas.getBoundingClientRect();

  const x = (e.clientX - rect.left) / rect.width * W;
  const y = (e.clientY - rect.top) / rect.height * H;

  if (selectedPhoto >= 0) {
    closeSelectedPhoto();
    return;
  }

  selectPhotoAt(x, y);
});


// Nhấn ESC để đóng ảnh
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && selectedPhoto >= 0) {
    closeSelectedPhoto();
  }
});


// ==============================
// VẼ CẢNH CHÍNH
// ==============================

function render(now) {
  const dt = Math.min((now - lastFrame) / 1000, .04);
  lastFrame = now;
  elapsed += dt;

  treeProgress = smooth(
    treeProgress,
    albumMode ? 0 : 1,
    4,
    dt
  );

  albumProgress = smooth(
    albumProgress,
    albumMode ? 1 : 0,
    4,
    dt
  );

  heartProgress = smooth(
    heartProgress,
    heartMode ? 1 : 0,
    5,
    dt
  );

  rotation += dt * 4;

  treeOffsetX = smooth(
    treeOffsetX,
    handDetected && gesture === "FIST"
      ? (palmX - .5) * 300
      : 0,
    5,
    dt
  );

  treeOffsetY = smooth(
    treeOffsetY,
    handDetected && gesture === "FIST"
      ? (palmY - .5) * 180
      : 0,
    5,
    dt
  );

  ctx.clearRect(0, 0, W, H);

  ctx.fillStyle = "#040512";
  ctx.fillRect(0, 0, W, H);

  // Sao nền
  for (let i = 0; i < 75; i++) {
    const x = (i * 173) % W;
    const y = (i * 97) % H;
    const p = 1.2 + 1.1 * Math.sin(elapsed * 1.7 + i);

    circle(x, y, p, "rgba(255,245,205,.65)");
  }

  // Tuyết rơi
  for (const s of snow) {
    s.x += Math.sin(elapsed * s.speed * .025 + s.phase) * s.sway * dt;
    s.y += s.speed * dt;

    if (s.y > H + 5) {
      s.y = -5;
      s.x = rand(100, 900);
    }

    circle(s.x, s.y, s.size, "rgba(255,255,255,.8)");
  }


  // Album ảnh
  photos.forEach((p, i) => {
    if (albumProgress > .02) {
      const dx = Math.sin(elapsed * p.speed + p.phase) * 48;
      const dy = Math.cos(elapsed * p.speed * .8 + p.phase) * 34;

      p.x = smooth(p.x, p.targetX + dx, 2.5, dt);
      p.y = smooth(p.y, p.targetY + dy, 2.5, dt);
    }

    const x = 500 + (p.x - 500) * albumProgress;
    const y = 400 + (p.y - 400) * albumProgress;

    // Chụm ngón tay để chọn ảnh
    if (
      handDetected &&
      albumMode &&
      !heartMode &&
      pinch < .045 &&
      !pinchPrevious &&
      Math.abs(indexX * W - x) < 85 &&
      Math.abs(indexY * H - y) < 70
    ) {
      selectedPhoto = i;
      selectedZoom = 1;
    }

    p.drawX = x;
    p.drawY = y;
  });


  // Vẽ ảnh tự do
  if (albumProgress > .02 && heartProgress < .98) {
    photos.forEach((p, i) => {
      if (i !== selectedPhoto) {
        drawPhoto(
          p,
          p.drawX,
          p.drawY,
          130,
          105,
          false,
          albumProgress * (1 - heartProgress)
        );
      }
    });
  }


  // Cây thông hạt 3D
  for (const p of particles) {
    const scatter = 1 - treeProgress;
    const pulse = Math.sin(elapsed * 2.5 + p.phase) * 2;

    let x = p.x + p.dx * 300 * scatter;
    let z = p.z + p.dz * 300 * scatter;
    let y = p.y + p.dy * 300 * scatter;

    const rx = x * Math.cos(rotation) - z * Math.sin(rotation);
    const rz = x * Math.sin(rotation) + z * Math.cos(rotation);

    const perspective = 700 / (700 + rz);

    const tx = 500 + treeOffsetX + rx * perspective;
    const ty = 410 + treeOffsetY + y * perspective + pulse;

    const ax = 500 + rx * 2;
    const ay = 400 + y * 1.8;

    let sx = tx + (ax - tx) * albumProgress;
    let sy = ty + (ay - ty) * albumProgress;

    sx += Math.sin(elapsed * .7 + p.phase) * 5 * albumProgress;
    sy += Math.cos(elapsed * .8 + p.phase) * 5 * albumProgress;

    let reveal = 1;

    if (
      handDetected &&
      albumProgress > .1 &&
      !heartMode
    ) {
      reveal = clamp(
        Math.hypot(
          sx - indexX * W,
          sy - indexY * H
        ) / 170,
        .12,
        1
      );
    }

    const af = treeProgress + albumProgress * reveal;

    if (af < .02) continue;

    const size = Math.max(1, p.size * perspective);
    const c = rgba(p.color, af);

    circle(sx, sy, size * 3, rgba(p.color, .20 * af));
    circle(sx, sy, size, c);
  }


  // Xoắn ốc xanh
  if (treeProgress > .03) {
    for (let i = 0; i < 260; i++) {
      const t = i / 259;
      const y = 680 - t * 540;
      const th = (680 - y) / 540;
      const r = (1 - th) * 205 + 8;
      const a = t * PI * 2 * 5 + elapsed * 1.15;

      const x = 500 + treeOffsetX + Math.cos(a) * r;
      const depth = Math.sin(a) * r;
      const pr = 700 / (700 + depth);

      const sx = 500 + (x - 500) * pr;
      const sy = 410 + (y - 410) * pr;

      const p = .6 + .4 * Math.sin(elapsed * 4 + i * .15);
      const sz = 2 + p * 2.2;

      circle(
        sx,
        sy,
        sz * 3,
        `rgba(80,210,255,${.12 * treeProgress * p})`
      );

      circle(
        sx,
        sy,
        sz,
        `rgba(130,225,255,${.9 * treeProgress * p})`
      );
    }
  }


  // Ngôi sao trên đỉnh cây
  if (treeProgress > .03) {
    const x = 500 + treeOffsetX;
    const y = 110 + treeOffsetY;

    circle(x, y, 48, "rgba(255,190,35,.08)");
    circle(x, y, 32, "rgba(255,210,80,.15)");

    for (let i = 0; i < 8; i++) {
      const a = i * PI / 4;

      line(
        [
          { x: x + Math.cos(a) * 8, y: y + Math.sin(a) * 8 },
          { x: x + Math.cos(a) * 43, y: y + Math.sin(a) * 43 }
        ],
        "rgba(255,220,110,.8)",
        2
      );
    }

    drawStar(x, y, 23, "rgba(255,220,100,.95)");
  }


  // Ảnh xếp thành hình trái tim
  if (albumProgress > .02 && heartProgress > .01) {
    photos.forEach((p, i) => {
      const t = -PI / 2 + i * 2 * PI / 7;
      const hp = heartPos(t);

      const x = p.drawX + (hp.x - p.drawX) * heartProgress;
      const y = p.drawY + (hp.y - p.drawY) * heartProgress;

      const pulse = 1 + .025 * Math.sin(elapsed * 3 + i);

      drawPhoto(
        p,
        x,
        y,
        112 * pulse,
        88 * pulse,
        true,
        heartProgress
      );
    });
  }


  // Ảnh được chọn sẽ hiện lớn
  if (selectedPhoto >= 0 && albumProgress > .02 && !heartMode) {
    drawSelectedPhoto();
  }


  // Trái tim phát sáng
  if (heartProgress > .01) {
    drawHeart();
  }


  // Con trỏ bàn tay
  if (
    handDetected &&
    albumMode &&
    !heartMode &&
    selectedPhoto < 0
  ) {
    circle(
      indexX * W,
      indexY * H,
      17,
      "rgba(80,210,255,.18)"
    );

    circle(
      indexX * W,
      indexY * H,
      7,
      "rgba(180,245,255,.95)"
    );
  }

  pinchPrevious =
    handDetected &&
    albumMode &&
    !heartMode &&
    pinch < .045;

  requestAnimationFrame(render);
}

requestAnimationFrame(render);


// ==============================
// NHẬN DIỆN CỬ CHỈ TAY
// ==============================

function detectGesture(lm) {
  const count = [
    [8, 6],
    [12, 10],
    [16, 14],
    [20, 18]
  ].filter(([a, b]) => lm[a].y < lm[b].y).length;

  return count === 0
    ? "FIST"
    : count >= 3
      ? "OPEN_PALM"
      : "OTHER";
}

function detectHeart(hands) {
  if (hands.length < 2) return false;

  const a = hands[0];
  const b = hands[1];

  const d = (p, q) =>
    Math.hypot(p.x - q.x, p.y - q.y);

  const size = (d(a[0], a[9]) + d(b[0], b[9])) / 2;

  const ig = d(a[8], b[8]);
  const tg = d(a[4], b[4]);

  const im = {
    x: (a[8].x + b[8].x) / 2,
    y: (a[8].y + b[8].y) / 2
  };

  const tm = {
    x: (a[4].x + b[4].x) / 2,
    y: (a[4].y + b[4].y) / 2
  };

  const vg = Math.abs(tm.y - im.y);
  const total = d(im, tm);

  return (
    ig < size * .65 &&
    tg < size * .65 &&
    vg > size * .15 &&
    vg < size * 1.5 &&
    total < size * 1.4
  );
}


// ==============================
// CAMERA
// ==============================

async function startCamera() {
  try {
    statusEl.textContent = "Đang xin quyền camera…";

    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "user" },
      audio: false
    });

    video.srcObject = stream;
    await video.play();

    const vision = await FilesetResolver.forVisionTasks(
      "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm"
    );

    landmarker = await HandLandmarker.createFromOptions(
      vision,
      {
        baseOptions: {
          modelAssetPath:
            "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task"
        },

        runningMode: "VIDEO",
        numHands: 2,

        minHandDetectionConfidence: .5,
        minHandPresenceConfidence: .5,
        minTrackingConfidence: .5
      }
    );

    cameraReady = true;
    cameraBtn.disabled = true;

    statusEl.textContent =
      "Camera đã bật — giơ nắm tay / mở bàn tay / tạo trái tim";

    trackHands();

  } catch (e) {
    statusEl.textContent =
      "Không bật được camera: " +
      e.message +
      " (hãy mở bằng HTTPS hoặc localhost)";
  }
}

function trackHands() {
  if (!cameraReady) return;

  if (video.currentTime !== lastVideoTime) {
    lastVideoTime = video.currentTime;

    const result = landmarker.detectForVideo(
      video,
      performance.now()
    );

    const hands = result.landmarks || [];

    handDetected = hands.length > 0;
    heartMode = detectHeart(hands);

    if (heartMode) {
      albumMode = true;
      selectedPhoto = -1;

    } else if (handDetected) {
      const lm = hands[0];

      gesture = detectGesture(lm);

      palmX = (
        lm[0].x +
        lm[5].x +
        lm[9].x +
        lm[13].x +
        lm[17].x
      ) / 5;

      palmY = (
        lm[0].y +
        lm[5].y +
        lm[9].y +
        lm[13].y +
        lm[17].y
      ) / 5;

      pinch = Math.hypot(
        lm[4].x - lm[8].x,
        lm[4].y - lm[8].y
      );

      indexX = lm[8].x;
      indexY = lm[8].y;

      if (gesture === "FIST" && !heartMode) {
        albumMode = false;
        selectedPhoto = -1;
        selectedZoom = 1;
      }

      if (gesture === "OPEN_PALM") {
        albumMode = true;
      }

    } else {
      gesture = "NO_HAND";
      pinch = 1;
    }
  }

  requestAnimationFrame(trackHands);
}


// ==============================
// NÚT CAMERA VÀ ÂM NHẠC
// ==============================

cameraBtn.addEventListener("click", startCamera);

soundBtn.addEventListener("click", async () => {
  try {
    await music.play();

    soundBtn.textContent = "Nhạc đang phát";
    soundBtn.disabled = true;

  } catch (e) {
    statusEl.textContent =
      "Trình duyệt chưa cho phát nhạc. Hãy thử nhấn Bật nhạc.";
  }
});


// Thử phát nhạc tự động
music.volume = .35;

music.play()
  .then(() => {
    soundBtn.textContent = "Nhạc đang phát";
    soundBtn.disabled = true;
  })
  .catch(() => {
    soundBtn.textContent = "Bật nhạc";
  });

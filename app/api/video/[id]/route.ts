import { NextRequest, NextResponse } from 'next/server';

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const id = params.id;
    const videoData = JSON.parse(Buffer.from(id, 'base64').toString('utf-8'));

    // Generate HTML page with video player
    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>Story Video</title>
  <style>
    body {
      margin: 0;
      padding: 20px;
      background: #000;
      display: flex;
      justify-content: center;
      align-items: center;
      min-height: 100vh;
      font-family: Arial, sans-serif;
    }
    .container {
      max-width: 1280px;
      width: 100%;
    }
    #videoCanvas {
      width: 100%;
      max-width: 1280px;
      background: #000;
      border-radius: 10px;
    }
    .controls {
      margin-top: 20px;
      text-align: center;
    }
    button {
      background: #667eea;
      color: white;
      border: none;
      padding: 10px 30px;
      font-size: 16px;
      border-radius: 5px;
      cursor: pointer;
      margin: 0 10px;
    }
    button:hover {
      background: #5568d3;
    }
    .info {
      color: white;
      text-align: center;
      margin-top: 10px;
    }
  </style>
</head>
<body>
  <div class="container">
    <canvas id="videoCanvas" width="1792" height="1024"></canvas>
    <div class="controls">
      <button id="playBtn">Play</button>
      <button id="pauseBtn">Pause</button>
      <button id="downloadBtn">Download</button>
    </div>
    <div class="info">
      <p id="status">Ready to play</p>
    </div>
  </div>

  <script>
    const videoData = ${JSON.stringify(videoData)};
    const canvas = document.getElementById('videoCanvas');
    const ctx = canvas.getContext('2d');
    const playBtn = document.getElementById('playBtn');
    const pauseBtn = document.getElementById('pauseBtn');
    const downloadBtn = document.getElementById('downloadBtn');
    const status = document.getElementById('status');

    let currentScene = 0;
    let isPlaying = false;
    let audioElement = null;

    async function loadImage(src) {
      return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = src;
      });
    }

    async function playScene(index) {
      if (index >= videoData.scenes.length) {
        status.textContent = 'Video finished!';
        isPlaying = false;
        currentScene = 0;
        return;
      }

      const scene = videoData.scenes[index];
      status.textContent = \`Playing scene \${index + 1} of \${videoData.scenes.length}\`;

      // Load and draw image
      const img = await loadImage(scene.image);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      // Play audio
      if (audioElement) {
        audioElement.pause();
      }

      audioElement = new Audio(scene.audio);
      audioElement.onended = () => {
        if (isPlaying) {
          currentScene++;
          playScene(currentScene);
        }
      };

      await audioElement.play();
    }

    playBtn.addEventListener('click', () => {
      if (!isPlaying) {
        isPlaying = true;
        playScene(currentScene);
      }
    });

    pauseBtn.addEventListener('click', () => {
      isPlaying = false;
      if (audioElement) {
        audioElement.pause();
      }
      status.textContent = 'Paused';
    });

    downloadBtn.addEventListener('click', () => {
      // Create a downloadable version with instructions
      const instructions = \`Story Video Generated

To create a final video file:
1. Install ffmpeg on your computer
2. Save all the scene images and audio files
3. Use ffmpeg to combine them into a video

Or use this app to play the video and screen record it.

Scene data is embedded in this page.
\`;

      const blob = new Blob([instructions], { type: 'text/plain' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'story-video-instructions.txt';
      a.click();
      URL.revokeObjectURL(url);
    });

    // Load first scene on start
    (async () => {
      if (videoData.scenes.length > 0) {
        const img = await loadImage(videoData.scenes[0].image);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      }
    })();
  </script>
</body>
</html>
    `;

    return new Response(html, {
      headers: {
        'Content-Type': 'text/html',
      },
    });
  } catch (error) {
    console.error('Error serving video:', error);
    return NextResponse.json({ error: 'Invalid video ID' }, { status: 400 });
  }
}

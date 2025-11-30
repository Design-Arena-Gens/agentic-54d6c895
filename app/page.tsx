'use client';

import { useState } from 'react';

export default function Home() {
  const [story, setStory] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [status, setStatus] = useState('');
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [videoUrl, setVideoUrl] = useState('');
  const [scenes, setScenes] = useState<string[]>([]);

  const generateVideo = async () => {
    if (!story.trim()) {
      setStatus('Please enter a story');
      return;
    }

    if (!apiKey.trim()) {
      setStatus('Please enter your OpenAI API key');
      return;
    }

    setProcessing(true);
    setStatus('Starting video generation...');
    setProgress(0);
    setVideoUrl('');
    setScenes([]);

    try {
      const response = await fetch('/api/generate-video', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ story, apiKey }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to generate video');
      }

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();

      if (!reader) {
        throw new Error('No response stream');
      }

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value);
        const lines = chunk.split('\n');

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const data = JSON.parse(line.slice(6));

            if (data.status) {
              setStatus(data.status);
            }

            if (data.progress !== undefined) {
              setProgress(data.progress);
            }

            if (data.scenes) {
              setScenes(data.scenes);
            }

            if (data.videoUrl) {
              setVideoUrl(data.videoUrl);
              setStatus('Video generated successfully!');
              setProgress(100);
            }

            if (data.error) {
              throw new Error(data.error);
            }
          }
        }
      }
    } catch (error: any) {
      setStatus(`Error: ${error.message}`);
      setProgress(0);
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="container">
      <div className="header">
        <h1>🎬 Story Video Generator</h1>
        <p>Transform your stories into engaging videos with AI-powered narration and visuals</p>
      </div>

      <div className="card">
        <div className="form-group">
          <label htmlFor="apiKey">OpenAI API Key</label>
          <input
            id="apiKey"
            type="text"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder="sk-..."
            disabled={processing}
          />
          <div className="example-story">
            <strong>Note:</strong> Your API key is only used for this session and is never stored.
            Get your API key from <a href="https://platform.openai.com/api-keys" target="_blank" rel="noopener noreferrer" style={{color: '#667eea'}}>OpenAI Platform</a>
          </div>
        </div>

        <div className="form-group">
          <label htmlFor="story">Your Story</label>
          <textarea
            id="story"
            value={story}
            onChange={(e) => setStory(e.target.value)}
            placeholder="Enter your story here..."
            disabled={processing}
          />
          <div className="example-story">
            <strong>Example Story:</strong>
            Once upon a time, there was a brave knight named Sir Roland. He lived in a magnificent castle overlooking the kingdom. One day, a dragon appeared in the mountains, threatening the peaceful village below. Sir Roland mounted his white horse and rode towards the dragon's lair. With courage and wisdom, he convinced the dragon to become the kingdom's protector instead of its enemy.
          </div>
        </div>

        <button
          className="button"
          onClick={generateVideo}
          disabled={processing}
        >
          {processing ? 'Generating...' : 'Generate Video'}
        </button>

        {status && (
          <div className={`status ${processing ? 'processing' : videoUrl ? 'success' : status.startsWith('Error') ? 'error' : ''}`}>
            <p>{status}</p>

            {processing && (
              <div className="progress">
                <div className="progress-bar">
                  <div className="progress-fill" style={{ width: `${progress}%` }}>
                    {progress}%
                  </div>
                </div>
              </div>
            )}

            {scenes.length > 0 && (
              <div className="scene-list">
                <strong>Scenes:</strong>
                {scenes.map((scene, index) => (
                  <div key={index} className="scene-item">
                    Scene {index + 1}: {scene}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {videoUrl && (
          <div className="video-preview">
            <h2>Your Generated Video</h2>
            <video controls src={videoUrl} />
            <br />
            <a href={videoUrl} download="story-video.webm">
              <button className="button download-button">
                Download Video
              </button>
            </a>
          </div>
        )}
      </div>
    </div>
  );
}

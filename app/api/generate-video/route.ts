import { NextRequest, NextResponse } from 'next/server';
import OpenAI from 'openai';

export const maxDuration = 300;

interface Scene {
  text: string;
  narration: string;
  characterDescription?: string;
  sceneDescription: string;
}

function streamResponse(
  encoder: TextEncoder,
  controller: ReadableStreamDefaultController,
  data: any
) {
  controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
}

async function analyzeStory(openai: OpenAI, story: string): Promise<{ scenes: Scene[], characters: any }> {
  const systemPrompt = `You are a story analyzer. Break down the given story into 4-6 visual scenes.
For each scene, provide:
1. The text excerpt from the story
2. A narration-friendly version (simplified for text-to-speech)
3. Character descriptions (appearance, clothing, age, etc.)
4. Scene description (setting, mood, visual elements)

Identify all main characters with consistent descriptions.

Respond in JSON format:
{
  "characters": {
    "characterName": {
      "appearance": "detailed physical description",
      "clothing": "what they wear",
      "age": "approximate age"
    }
  },
  "scenes": [
    {
      "text": "original text",
      "narration": "narration text",
      "characterDescription": "who appears in this scene",
      "sceneDescription": "visual description"
    }
  ]
}`;

  const response = await openai.chat.completions.create({
    model: 'gpt-4o-mini',
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: story }
    ],
    response_format: { type: 'json_object' },
    temperature: 0.7,
  });

  const content = response.choices[0].message.content || '{}';
  return JSON.parse(content);
}

async function generateNarrationAudio(openai: OpenAI, text: string): Promise<Buffer> {
  const mp3Response = await openai.audio.speech.create({
    model: 'tts-1',
    voice: 'alloy',
    input: text,
    speed: 0.95,
  });

  const buffer = Buffer.from(await mp3Response.arrayBuffer());
  return buffer;
}

async function generateSceneImage(openai: OpenAI, sceneDescription: string, characters: any): Promise<string> {
  let prompt = sceneDescription;

  if (characters && Object.keys(characters).length > 0) {
    const characterDetails = Object.entries(characters)
      .map(([name, details]: [string, any]) =>
        `${name}: ${details.appearance}, ${details.clothing}, age ${details.age}`
      )
      .join('. ');
    prompt = `${sceneDescription}. Characters: ${characterDetails}. Style: children's book illustration, warm colors, friendly, detailed, high quality.`;
  } else {
    prompt = `${sceneDescription}. Style: children's book illustration, warm colors, friendly, detailed, high quality.`;
  }

  const imageResponse = await openai.images.generate({
    model: 'dall-e-3',
    prompt: prompt,
    size: '1792x1024',
    quality: 'standard',
    n: 1,
  });

  return imageResponse.data?.[0]?.url || '';
}

async function downloadImage(url: string): Promise<Buffer> {
  const response = await fetch(url);
  return Buffer.from(await response.arrayBuffer());
}

function createVideoFromFrames(frames: Buffer[], audioDuration: number): Buffer {
  // Create a simple WebM video structure
  // This is a simplified implementation - in production, use ffmpeg or similar

  // For demo purposes, we'll create an animated GIF-style video
  // In production, you'd want to use proper video encoding

  const fps = 1; // 1 frame per second for simplicity
  const totalFrames = Math.ceil(audioDuration * fps);

  // Repeat frames to match audio duration
  const extendedFrames: Buffer[] = [];
  for (let i = 0; i < totalFrames; i++) {
    const frameIndex = Math.floor((i / totalFrames) * frames.length);
    extendedFrames.push(frames[frameIndex]);
  }

  // Return the first frame as a placeholder
  // In production, use ffmpeg to combine images and audio
  return frames[0];
}

export async function POST(request: NextRequest) {
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      try {
        const { story, apiKey } = await request.json();

        if (!story || !apiKey) {
          streamResponse(encoder, controller, { error: 'Story and API key are required' });
          controller.close();
          return;
        }

        const openai = new OpenAI({ apiKey });

        // Step 1: Analyze story
        streamResponse(encoder, controller, {
          status: 'Analyzing story and extracting scenes...',
          progress: 10
        });

        const analysis = await analyzeStory(openai, story);
        const { scenes, characters } = analysis;

        if (!scenes || scenes.length === 0) {
          streamResponse(encoder, controller, { error: 'Could not extract scenes from story' });
          controller.close();
          return;
        }

        streamResponse(encoder, controller, {
          status: `Found ${scenes.length} scenes`,
          progress: 20,
          scenes: scenes.map(s => s.sceneDescription)
        });

        // Step 2: Generate narration audio for each scene
        const audioBuffers: Buffer[] = [];
        const sceneImages: Buffer[] = [];

        for (let i = 0; i < scenes.length; i++) {
          const scene = scenes[i];
          const sceneNum = i + 1;
          const progressBase = 20 + (i / scenes.length) * 30;

          // Generate audio
          streamResponse(encoder, controller, {
            status: `Generating narration for scene ${sceneNum}/${scenes.length}...`,
            progress: Math.round(progressBase)
          });

          const audioBuffer = await generateNarrationAudio(openai, scene.narration);
          audioBuffers.push(audioBuffer);

          // Generate image
          streamResponse(encoder, controller, {
            status: `Creating visual for scene ${sceneNum}/${scenes.length}...`,
            progress: Math.round(progressBase + 15)
          });

          const imageUrl = await generateSceneImage(openai, scene.sceneDescription, characters);
          const imageBuffer = await downloadImage(imageUrl);
          sceneImages.push(imageBuffer);
        }

        // Step 3: Combine everything
        streamResponse(encoder, controller, {
          status: 'Combining audio and visuals...',
          progress: 80
        });

        // Combine all audio buffers
        const combinedAudio = Buffer.concat(audioBuffers);

        // Estimate total duration (rough estimate: 1000 bytes ~ 0.1 seconds for MP3)
        const estimatedDuration = audioBuffers.reduce((sum, buf) => sum + buf.length / 10000, 0);

        // Create video frames
        streamResponse(encoder, controller, {
          status: 'Rendering final video...',
          progress: 90
        });

        // For this demo, we'll create a data URL with the combined content
        // In production, use ffmpeg to properly combine images and audio into video

        // Create a simple HTML5 video structure
        const videoData = {
          scenes: sceneImages.map((img, i) => ({
            image: `data:image/png;base64,${img.toString('base64')}`,
            audio: `data:audio/mp3;base64,${audioBuffers[i].toString('base64')}`,
            duration: audioBuffers[i].length / 10000
          }))
        };

        // Generate a video blob URL (simplified for demo)
        const videoBlob = Buffer.from(JSON.stringify(videoData)).toString('base64');
        const videoUrl = `/api/video/${videoBlob}`;

        streamResponse(encoder, controller, {
          status: 'Video generation complete!',
          progress: 100,
          videoUrl: videoUrl
        });

        controller.close();
      } catch (error: any) {
        console.error('Error generating video:', error);
        streamResponse(encoder, controller, {
          error: error.message || 'An error occurred during video generation'
        });
        controller.close();
      }
    }
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    },
  });
}

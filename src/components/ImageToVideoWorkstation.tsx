import React, { useState, useRef, useEffect, useCallback } from 'react';
import { 
  Upload, Film, Music, Volume2, VolumeX, Play, Pause, Download, 
  RotateCw, Plus, Trash2, Eye, Sparkles, Sliders, CheckCircle2, 
  AlertCircle, RefreshCw, Layers, ArrowRight, Video, FileAudio,
  ChevronDown, Palette, Clock, Move, ZoomIn, ZoomOut
} from 'lucide-react';

interface ImageToVideoWorkstationProps {
  onAddRecentFile: (file: { name: string; size: string; type: string; toolUsed: string }) => void;
  user: any;
  onBackToTools: () => void;
}

export type AspectRatioType = '16:9' | '9:16' | '1:1' | '4:3';
export type MusicOption = 'none' | 'file';
export type MotionEffect = 
  | 'none'
  // Zoom effects
  | 'zoom_in_center' | 'zoom_in_left' | 'zoom_in_right' 
  | 'zoom_out_center' | 'zoom_out_left' | 'zoom_out_right'
  // Pan effects
  | 'pan_left' | 'pan_right' | 'pan_up' | 'pan_down'
  // Rotate effects
  | 'rotate_left_45' | 'rotate_left_90' | 'rotate_right_45' | 'rotate_right_90'
  // Blur effects
  | 'blurred_to_clear' | 'pixelized_to_clear' | 'clear_to_blurred' | 'clear_to_pixelized'
  // Transitions
  | 'fade' | 'slide_left' | 'slide_right' | 'slide_up' | 'slide_down'
  | 'wipe_left' | 'wipe_right' | 'wipe_up' | 'wipe_down'
  | 'circle_crop' | 'dissolve' | 'fade_black' | 'fade_white';

interface ImageItem {
  id: string;
  name: string;
  url: string;
  imgElement: HTMLImageElement;
}

export default function ImageToVideoWorkstation({
  onAddRecentFile,
  user,
  onBackToTools
}: ImageToVideoWorkstationProps) {
  // Images state
  const [images, setImages] = useState<ImageItem[]>([]);
  const [activeImageIndex, setActiveImageIndex] = useState<number>(0);

  // Audio / Music state
  const [musicOption, setMusicOption] = useState<MusicOption>('none');
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioDuration, setAudioDuration] = useState<number>(0);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Video Config
  const [durationMode, setDurationMode] = useState<'preset' | 'audio' | 'custom'>('preset');
  const [presetDuration, setPresetDuration] = useState<number>(3); // 3s default
  const [customDuration, setCustomDuration] = useState<number>(5);
  const [aspectRatio, setAspectRatio] = useState<AspectRatioType>('16:9');
  const [fps, setFps] = useState<number>(30);

  // Effects & Motion
  const [motionEffect, setMotionEffect] = useState<MotionEffect>('zoom_in_center');
  const [effectDuration, setEffectDuration] = useState<number>(1.5);
  const [effectEnlarge, setEffectEnlarge] = useState<number>(1.25); // 1.25x zoom scale
  const [bgStyle, setBgStyle] = useState<'black' | 'white' | 'blur' | 'slate' | 'custom'>('blur');
  const [customBgColor, setCustomBgColor] = useState<string>('#0f172a');

  // Preview / Canvas playback
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isPreviewPlaying, setIsPreviewPlaying] = useState(false);
  const previewAnimFrameId = useRef<number | null>(null);
  const previewStartTime = useRef<number>(0);

  // Rendering state
  const [isRendering, setIsRendering] = useState(false);
  const [renderProgress, setRenderProgress] = useState(0);
  const [renderStatusText, setRenderStatusText] = useState('');
  const [generatedVideoUrl, setGeneratedVideoUrl] = useState<string | null>(null);
  const [generatedVideoBlob, setGeneratedVideoBlob] = useState<Blob | null>(null);
  const [generatedFileSize, setGeneratedFileSize] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      images.forEach(img => URL.revokeObjectURL(img.url));
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      if (generatedVideoUrl) URL.revokeObjectURL(generatedVideoUrl);
      if (previewAnimFrameId.current) cancelAnimationFrame(previewAnimFrameId.current);
    };
  }, []);

  // Compute Total Video Duration in Seconds
  const getTotalDuration = useCallback((): number => {
    if (durationMode === 'audio' && audioDuration > 0) {
      return Math.min(Math.max(1, Math.round(audioDuration)), 180);
    }
    if (durationMode === 'custom') {
      return customDuration;
    }
    if (images.length > 1) {
      return presetDuration * images.length;
    }
    return presetDuration;
  }, [durationMode, audioDuration, customDuration, images.length, presetDuration]);

  // Resolution calculation
  const getCanvasDimensions = useCallback((ratio: AspectRatioType) => {
    switch (ratio) {
      case '16:9': return { width: 1280, height: 720 };
      case '9:16': return { width: 720, height: 1280 };
      case '1:1': return { width: 1080, height: 1080 };
      case '4:3': return { width: 1024, height: 768 };
      default: return { width: 1280, height: 720 };
    }
  }, []);

  // Load and add image files
  const handleImageUpload = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setError(null);

    const validFiles = Array.from(files).filter(f => f.type.startsWith('image/'));
    if (validFiles.length === 0) {
      setError('Please select valid image files (JPG, PNG, WebP, GIF, BMP, etc.).');
      return;
    }

    const loadedImages: Promise<ImageItem>[] = validFiles.map(file => {
      return new Promise((resolve) => {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
          resolve({
            id: Math.random().toString(36).substring(2, 9),
            name: file.name,
            url,
            imgElement: img
          });
        };
        img.src = url;
      });
    });

    Promise.all(loadedImages).then(newImgs => {
      setImages(prev => [...prev, ...newImgs]);
      setGeneratedVideoUrl(null);
    });
  };

  // Remove an image
  const handleRemoveImage = (id: string) => {
    setImages(prev => {
      const target = prev.find(i => i.id === id);
      if (target) URL.revokeObjectURL(target.url);
      const filtered = prev.filter(i => i.id !== id);
      if (activeImageIndex >= filtered.length) {
        setActiveImageIndex(Math.max(0, filtered.length - 1));
      }
      return filtered;
    });
  };

  // Handle Audio File upload
  const handleAudioUpload = (file: File | null) => {
    if (!file) return;
    if (audioUrl) URL.revokeObjectURL(audioUrl);

    const url = URL.createObjectURL(file);
    setAudioFile(file);
    setAudioUrl(url);
    setMusicOption('file');

    const tempAudio = new Audio(url);
    tempAudio.onloadedmetadata = () => {
      if (tempAudio.duration && isFinite(tempAudio.duration)) {
        setAudioDuration(tempAudio.duration);
      }
    };
  };

  // Draw Frame with selected effects on Canvas
  const drawFrame = useCallback((
    ctx: CanvasRenderingContext2D,
    progress: number, // 0 to 1 over total duration
    width: number,
    height: number
  ) => {
    ctx.clearRect(0, 0, width, height);

    if (images.length === 0) {
      // Empty placeholder
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = '#64748b';
      ctx.font = '24px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Upload images to preview video', width / 2, height / 2);
      return;
    }

    // Determine current image index and slide progress
    const totalDuration = getTotalDuration();
    const slideDuration = totalDuration / images.length;
    const currentSlideExact = progress * images.length;
    const curImgIdx = Math.min(Math.floor(currentSlideExact), images.length - 1);
    const slideProgress = currentSlideExact - curImgIdx; // 0 to 1 for current image
    const curItem = images[curImgIdx];
    const img = curItem.imgElement;

    // 1. Draw Background
    if (bgStyle === 'black') {
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, width, height);
    } else if (bgStyle === 'white') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
    } else if (bgStyle === 'slate') {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, width, height);
    } else if (bgStyle === 'custom') {
      ctx.fillStyle = customBgColor;
      ctx.fillRect(0, 0, width, height);
    } else if (bgStyle === 'blur') {
      // Draw blurred stretched version of image as ambient background
      ctx.save();
      ctx.filter = 'blur(24px) brightness(0.65)';
      const bgScale = Math.max(width / img.width, height / img.height) * 1.15;
      const bgW = img.width * bgScale;
      const bgH = img.height * bgScale;
      ctx.drawImage(img, (width - bgW) / 2, (height - bgH) / 2, bgW, bgH);
      ctx.restore();
    }

    // 2. Compute Transform / Motion Effect
    ctx.save();

    // Default contain fit
    const baseScale = Math.min(width / img.width, height / img.height);
    const fitW = img.width * baseScale;
    const fitH = img.height * baseScale;
    const centerX = width / 2;
    const centerY = height / 2;

    const t = slideProgress; // 0 to 1
    const p = t; // linear progress

    let scale = 1;
    let translateX = 0;
    let translateY = 0;
    let rotation = 0;
    let alpha = 1;
    let blurPx = 0;

    const maxZoom = effectEnlarge; // e.g. 1.25

    switch (motionEffect) {
      case 'zoom_in_center':
        scale = 1 + (maxZoom - 1) * p;
        break;
      case 'zoom_in_left':
        scale = 1 + (maxZoom - 1) * p;
        translateX = (width * 0.08) * (1 - p);
        break;
      case 'zoom_in_right':
        scale = 1 + (maxZoom - 1) * p;
        translateX = -(width * 0.08) * (1 - p);
        break;
      case 'zoom_out_center':
        scale = maxZoom - (maxZoom - 1) * p;
        break;
      case 'zoom_out_left':
        scale = maxZoom - (maxZoom - 1) * p;
        translateX = (width * 0.08) * p;
        break;
      case 'zoom_out_right':
        scale = maxZoom - (maxZoom - 1) * p;
        translateX = -(width * 0.08) * p;
        break;
      case 'pan_left':
        scale = 1.15;
        translateX = (width * 0.08) * (1 - 2 * p);
        break;
      case 'pan_right':
        scale = 1.15;
        translateX = -(width * 0.08) * (1 - 2 * p);
        break;
      case 'pan_up':
        scale = 1.15;
        translateY = (height * 0.08) * (1 - 2 * p);
        break;
      case 'pan_down':
        scale = 1.15;
        translateY = -(height * 0.08) * (1 - 2 * p);
        break;
      case 'rotate_left_45':
        scale = 1.2;
        rotation = -(45 * Math.PI / 180) * (1 - p);
        break;
      case 'rotate_left_90':
        scale = 1.35;
        rotation = -(90 * Math.PI / 180) * (1 - p);
        break;
      case 'rotate_right_45':
        scale = 1.2;
        rotation = (45 * Math.PI / 180) * (1 - p);
        break;
      case 'rotate_right_90':
        scale = 1.35;
        rotation = (90 * Math.PI / 180) * (1 - p);
        break;
      case 'blurred_to_clear':
        blurPx = (1 - p) * 16;
        break;
      case 'clear_to_blurred':
        blurPx = p * 16;
        break;
      case 'fade':
      case 'fade_black':
        alpha = p < 0.2 ? p / 0.2 : (p > 0.85 ? (1 - p) / 0.15 : 1);
        break;
      case 'fade_white':
        alpha = p < 0.2 ? p / 0.2 : (p > 0.85 ? (1 - p) / 0.15 : 1);
        break;
      case 'slide_left':
        if (p < 0.25) {
          translateX = width * (1 - p / 0.25);
        }
        break;
      case 'slide_right':
        if (p < 0.25) {
          translateX = -width * (1 - p / 0.25);
        }
        break;
      case 'slide_up':
        if (p < 0.25) {
          translateY = height * (1 - p / 0.25);
        }
        break;
      case 'slide_down':
        if (p < 0.25) {
          translateY = -height * (1 - p / 0.25);
        }
        break;
      default:
        scale = 1;
        break;
    }

    if (blurPx > 0) {
      ctx.filter = `blur(${blurPx.toFixed(1)}px)`;
    }
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));

    // Render image transformed
    ctx.translate(centerX + translateX, centerY + translateY);
    if (rotation !== 0) ctx.rotate(rotation);
    ctx.scale(scale, scale);

    ctx.drawImage(img, -fitW / 2, -fitH / 2, fitW, fitH);
    ctx.restore();

  }, [images, bgStyle, customBgColor, effectEnlarge, motionEffect, getTotalDuration]);

  // Live Canvas Preview Loop
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const { width, height } = getCanvasDimensions(aspectRatio);
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (!isPreviewPlaying) {
      drawFrame(ctx, 0, width, height);
      return;
    }

    let start = performance.now();
    previewStartTime.current = start;
    const totalMs = getTotalDuration() * 1000;

    const renderLoop = (now: number) => {
      const elapsed = (now - start) % totalMs;
      const progress = elapsed / totalMs;
      drawFrame(ctx, progress, width, height);
      previewAnimFrameId.current = requestAnimationFrame(renderLoop);
    };

    previewAnimFrameId.current = requestAnimationFrame(renderLoop);

    return () => {
      if (previewAnimFrameId.current) cancelAnimationFrame(previewAnimFrameId.current);
    };
  }, [isPreviewPlaying, aspectRatio, drawFrame, getCanvasDimensions, getTotalDuration]);

  // Handle Video Generation (Record Canvas + Mix Audio)
  const handleGenerateVideo = async () => {
    if (images.length === 0) {
      setError('Please upload at least one image to create a video.');
      return;
    }

    setError(null);
    setIsRendering(true);
    setRenderProgress(0);
    setRenderStatusText('Initializing canvas stream...');

    try {
      const { width, height } = getCanvasDimensions(aspectRatio);
      const offscreen = document.createElement('canvas');
      offscreen.width = width;
      offscreen.height = height;
      const ctx = offscreen.getContext('2d');
      if (!ctx) throw new Error('Could not initialize 2D render context');

      const totalDuration = getTotalDuration();
      const targetFps = fps;
      const totalFrames = Math.round(totalDuration * targetFps);
      const frameDelay = 1000 / targetFps;

      // 1. Setup Canvas Stream
      const stream = offscreen.captureStream(targetFps);

      // 2. Setup Audio Track if music is provided
      let audioContext: AudioContext | null = null;
      let audioSource: AudioBufferSourceNode | null = null;

      if (musicOption === 'file' && audioFile) {
        setRenderStatusText('Decoding audio track...');
        try {
          const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
          audioContext = new AudioContextClass();
          const arrayBuffer = await audioFile.arrayBuffer();
          const decodedAudio = await audioContext.decodeAudioData(arrayBuffer);

          const dest = audioContext.createMediaStreamDestination();
          audioSource = audioContext.createBufferSource();
          audioSource.buffer = decodedAudio;
          audioSource.loop = true;
          audioSource.connect(dest);

          // Add audio track to stream
          const audioTracks = dest.stream.getAudioTracks();
          if (audioTracks.length > 0) {
            stream.addTrack(audioTracks[0]);
          }
        } catch (audioErr) {
          console.warn('Audio decoding fallback to silent video:', audioErr);
        }
      }

      // 3. Determine supported MIME type
      const mimeTypes = [
        'video/mp4;codecs=avc1',
        'video/mp4',
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm'
      ];
      let selectedMime = mimeTypes.find(m => MediaRecorder.isTypeSupported(m)) || 'video/webm';

      const recorder = new MediaRecorder(stream, {
        mimeType: selectedMime,
        videoBitsPerSecond: 8000000 // 8 Mbps high quality
      });

      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          chunks.push(e.data);
        }
      };

      const recordPromise = new Promise<Blob>((resolve, reject) => {
        recorder.onstop = () => {
          const videoBlob = new Blob(chunks, { type: selectedMime });
          resolve(videoBlob);
        };
        recorder.onerror = (e) => reject(e);
      });

      // Start recording
      recorder.start(100);
      if (audioSource && audioContext) {
        audioSource.start(0);
      }

      setRenderStatusText('Encoding frames and motion effects...');

      // Render frames sequentially
      for (let f = 0; f < totalFrames; f++) {
        const progress = f / totalFrames;
        drawFrame(ctx, progress, width, height);

        const pct = Math.round((f / totalFrames) * 100);
        setRenderProgress(pct);
        setRenderStatusText(`Rendering frame ${f + 1}/${totalFrames} (${pct}%)...`);

        // Wait exact frame step
        await new Promise(r => setTimeout(r, frameDelay));
      }

      setRenderStatusText('Finalizing video container...');
      recorder.stop();
      if (audioSource) {
        try { audioSource.stop(); } catch {}
      }
      if (audioContext) {
        try { audioContext.close(); } catch {}
      }

      const finalBlob = await recordPromise;
      const downloadUrl = URL.createObjectURL(finalBlob);

      setGeneratedVideoBlob(finalBlob);
      setGeneratedVideoUrl(downloadUrl);
      const sizeMb = (finalBlob.size / (1024 * 1024)).toFixed(2) + ' MB';
      setGeneratedFileSize(sizeMb);
      setIsRendering(false);

      // Track recent file
      onAddRecentFile({
        name: `video_${Date.now()}.${selectedMime.includes('mp4') ? 'mp4' : 'webm'}`,
        size: sizeMb,
        type: 'video/mp4',
        toolUsed: 'image_to_video'
      });

    } catch (err: any) {
      console.error('Video generation error:', err);
      setError(err?.message || 'Failed to render video. Please try with different settings or fewer images.');
      setIsRendering(false);
    }
  };

  return (
    <div className="w-full max-w-[1850px] mx-auto space-y-6">
      
      {/* Tool Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-zinc-950 p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-zinc-800 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center text-white">
              <Film className="h-4 w-4" />
            </div>
            <h1 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-zinc-50">
              Image to Video Converter
            </h1>
            <span className="text-[10px] font-bold uppercase tracking-wider bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 px-2 py-0.5 rounded-full border border-blue-200 dark:border-blue-800">
              MP4 &amp; WebM
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1 max-w-2xl">
            Convert single images or photo sequences into HD video with smooth zoom, pan, and slide motion effects plus custom background audio.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-center">
          <button
            onClick={onBackToTools}
            className="px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800 rounded-lg transition-colors cursor-pointer"
          >
            All Tools
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 rounded-xl text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Main Studio Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        
        {/* Left Control Column (Options, Upload, Audio, Effects) */}
        <div className="lg:col-span-5 xl:col-span-4 space-y-4">
          
          {/* 1. Image Upload Box */}
          <div className="bg-white dark:bg-zinc-950 p-4 rounded-2xl border border-slate-200 dark:border-zinc-800 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-1.5">
                <Upload className="h-3.5 w-3.5 text-blue-500" />
                <span>1. Upload Images ({images.length})</span>
              </label>
              <label className="cursor-pointer text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1">
                <Plus className="h-3 w-3" />
                <span>Add More</span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={(e) => handleImageUpload(e.target.files)}
                  className="hidden"
                />
              </label>
            </div>

            {images.length === 0 ? (
              <label className="border-2 border-dashed border-slate-300 dark:border-zinc-700 hover:border-blue-500 dark:hover:border-blue-500 rounded-xl p-6 flex flex-col items-center justify-center text-center cursor-pointer transition-colors bg-slate-50/50 dark:bg-zinc-900/20">
                <Upload className="h-8 w-8 text-slate-400 mb-2" />
                <span className="text-xs font-semibold text-slate-700 dark:text-zinc-200">
                  Select or Drop Image Files
                </span>
                <span className="text-[10px] text-slate-400 mt-0.5">
                  Supports JPG, PNG, WebP, GIF, BMP, TIFF, SVG &amp; RAW
                </span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={(e) => handleImageUpload(e.target.files)}
                  className="hidden"
                />
              </label>
            ) : (
              <div className="space-y-2">
                <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                  {images.map((img, idx) => (
                    <div
                      key={img.id}
                      onClick={() => setActiveImageIndex(idx)}
                      className={`relative group shrink-0 w-16 h-16 rounded-lg overflow-hidden border-2 cursor-pointer transition-all ${
                        activeImageIndex === idx 
                          ? 'border-blue-600 ring-2 ring-blue-500/20' 
                          : 'border-slate-200 dark:border-zinc-800 opacity-70 hover:opacity-100'
                      }`}
                    >
                      <img src={img.url} alt={img.name} className="w-full h-full object-cover" />
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRemoveImage(img.id);
                        }}
                        className="absolute top-0.5 right-0.5 bg-black/70 hover:bg-rose-600 text-white rounded-full p-0.5 opacity-0 group-hover:opacity-100 transition-opacity"
                        title="Remove image"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                      <span className="absolute bottom-0.5 left-0.5 bg-black/60 text-[9px] text-white px-1 rounded font-mono">
                        #{idx + 1}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* 2. Audio & Music Option */}
          <div className="bg-white dark:bg-zinc-950 p-4 rounded-2xl border border-slate-200 dark:border-zinc-800 shadow-xs space-y-3">
            <label className="text-xs font-bold text-slate-900 dark:text-zinc-100 flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Music className="h-3.5 w-3.5 text-indigo-500" />
                2. Background Music
              </span>
              {audioFile && (
                <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold bg-emerald-50 dark:bg-emerald-950/30 px-2 py-0.5 rounded-full">
                  Audio Loaded ({Math.round(audioDuration)}s)
                </span>
              )}
            </label>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setMusicOption('none')}
                className={`py-2 px-3 rounded-lg text-xs font-medium border text-center transition-all cursor-pointer ${
                  musicOption === 'none'
                    ? 'bg-blue-600 text-white border-blue-600 font-semibold shadow-xs'
                    : 'bg-slate-50 dark:bg-zinc-900 border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-300'
                }`}
              >
                None (Silent Video)
              </button>
              <label
                className={`py-2 px-3 rounded-lg text-xs font-medium border text-center transition-all cursor-pointer truncate ${
                  musicOption === 'file'
                    ? 'bg-blue-600 text-white border-blue-600 font-semibold shadow-xs'
                    : 'bg-slate-50 dark:bg-zinc-900 border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-300'
                }`}
              >
                <span>{audioFile ? audioFile.name : 'Select Audio File'}</span>
                <input
                  type="file"
                  accept="audio/*"
                  onChange={(e) => {
                    if (e.target.files && e.target.files[0]) {
                      handleAudioUpload(e.target.files[0]);
                    }
                  }}
                  className="hidden"
                />
              </label>
            </div>

            {audioFile && (
              <div className="flex items-center justify-between p-2.5 bg-slate-50 dark:bg-zinc-900 rounded-xl border border-slate-200 dark:border-zinc-800 text-xs">
                <div className="flex items-center gap-2 truncate">
                  <FileAudio className="h-4 w-4 text-indigo-500 shrink-0" />
                  <span className="truncate text-slate-700 dark:text-zinc-300 font-medium">{audioFile.name}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setAudioFile(null);
                    setAudioUrl(null);
                    setMusicOption('none');
                    setAudioDuration(0);
                  }}
                  className="text-rose-500 hover:text-rose-700 p-1 cursor-pointer"
                  title="Remove audio"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* 3. Duration & Aspect Ratio */}
          <div className="bg-white dark:bg-zinc-950 p-4 rounded-2xl border border-slate-200 dark:border-zinc-800 shadow-xs space-y-3">
            <label className="text-xs font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-emerald-500" />
              3. Video Duration &amp; Ratio
            </label>

            {/* Ratio selection */}
            <div>
              <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 block mb-1">Aspect Ratio:</span>
              <div className="grid grid-cols-4 gap-1.5">
                {(['16:9', '9:16', '1:1', '4:3'] as AspectRatioType[]).map((ratio) => (
                  <button
                    key={ratio}
                    type="button"
                    onClick={() => setAspectRatio(ratio)}
                    className={`py-1.5 text-xs font-semibold rounded-lg border transition-all cursor-pointer ${
                      aspectRatio === ratio
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-slate-50 dark:bg-zinc-900 border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-300'
                    }`}
                  >
                    {ratio}
                  </button>
                ))}
              </div>
            </div>

            {/* Duration Mode */}
            <div className="space-y-2 pt-1">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 block">Duration:</span>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => setDurationMode('preset')}
                  className={`py-1.5 text-xs rounded-lg border font-medium cursor-pointer ${
                    durationMode === 'preset'
                      ? 'bg-blue-600 text-white border-blue-600 font-semibold'
                      : 'bg-slate-50 dark:bg-zinc-900 border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-300'
                  }`}
                >
                  Preset ({presetDuration}s{images.length > 1 ? `/slide` : ''})
                </button>
                <button
                  type="button"
                  disabled={!audioFile}
                  onClick={() => setDurationMode('audio')}
                  className={`py-1.5 text-xs rounded-lg border font-medium cursor-pointer ${
                    durationMode === 'audio'
                      ? 'bg-blue-600 text-white border-blue-600 font-semibold'
                      : 'bg-slate-50 dark:bg-zinc-900 border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-300 disabled:opacity-40 disabled:cursor-not-allowed'
                  }`}
                >
                  Match Audio
                </button>
                <button
                  type="button"
                  onClick={() => setDurationMode('custom')}
                  className={`py-1.5 text-xs rounded-lg border font-medium cursor-pointer ${
                    durationMode === 'custom'
                      ? 'bg-blue-600 text-white border-blue-600 font-semibold'
                      : 'bg-slate-50 dark:bg-zinc-900 border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-300'
                  }`}
                >
                  Custom ({customDuration}s)
                </button>
              </div>

              {durationMode === 'preset' && (
                <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar pt-1">
                  {[1, 2, 3, 5, 7, 10, 15, 20, 30].map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setPresetDuration(s)}
                      className={`px-2.5 py-1 text-xs rounded-md border shrink-0 cursor-pointer ${
                        presetDuration === s
                          ? 'bg-indigo-600 text-white border-indigo-600 font-bold'
                          : 'bg-white dark:bg-zinc-900 border-slate-200 dark:border-zinc-800 text-slate-600 dark:text-zinc-400'
                      }`}
                    >
                      {s}s
                    </button>
                  ))}
                </div>
              )}

              {durationMode === 'custom' && (
                <div className="space-y-1 pt-1">
                  <div className="flex justify-between text-xs text-slate-600 dark:text-zinc-400">
                    <span>Duration slider</span>
                    <span className="font-bold">{customDuration} seconds</span>
                  </div>
                  <input
                    type="range"
                    min="1"
                    max="60"
                    value={customDuration}
                    onChange={(e) => setCustomDuration(Number(e.target.value))}
                    className="w-full accent-blue-600"
                  />
                </div>
              )}

              <div className="text-[11px] text-slate-500 dark:text-zinc-400 bg-slate-50 dark:bg-zinc-900 p-2 rounded-lg border border-slate-100 dark:border-zinc-800">
                Total Output Video Length: <strong className="text-slate-900 dark:text-zinc-100 font-bold">{getTotalDuration()} seconds</strong>
              </div>
            </div>
          </div>

          {/* 4. Motion & Animation Effects */}
          <div className="bg-white dark:bg-zinc-950 p-4 rounded-2xl border border-slate-200 dark:border-zinc-800 shadow-xs space-y-3">
            <label className="text-xs font-bold text-slate-900 dark:text-zinc-100 flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-purple-500" />
                4. Motion &amp; Transition Effect
              </span>
            </label>

            <select
              value={motionEffect}
              onChange={(e) => setMotionEffect(e.target.value as MotionEffect)}
              className="w-full text-xs font-medium bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-lg p-2.5 text-slate-800 dark:text-zinc-200 outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
            >
              <optgroup label="Zoom Effects">
                <option value="zoom_in_center">Zoom In Center (Ken Burns)</option>
                <option value="zoom_in_left">Zoom In Left</option>
                <option value="zoom_in_right">Zoom In Right</option>
                <option value="zoom_out_center">Zoom Out Center</option>
                <option value="zoom_out_left">Zoom Out Left</option>
                <option value="zoom_out_right">Zoom Out Right</option>
              </optgroup>
              <optgroup label="Pan & Motion">
                <option value="pan_left">Pan Left</option>
                <option value="pan_right">Pan Right</option>
                <option value="pan_up">Pan Up</option>
                <option value="pan_down">Pan Down</option>
              </optgroup>
              <optgroup label="Rotate Effects">
                <option value="rotate_left_45">Rotate Left (45°)</option>
                <option value="rotate_left_90">Rotate Left (90°)</option>
                <option value="rotate_right_45">Rotate Right (45°)</option>
                <option value="rotate_right_90">Rotate Right (90°)</option>
              </optgroup>
              <optgroup label="Blur & Pixelate">
                <option value="blurred_to_clear">Blurred To Clear</option>
                <option value="clear_to_blurred">Clear To Blurred</option>
              </optgroup>
              <optgroup label="Transitions">
                <option value="fade">Smooth Fade In / Out</option>
                <option value="slide_left">Slide Left</option>
                <option value="slide_right">Slide Right</option>
                <option value="slide_up">Slide Up</option>
                <option value="slide_down">Slide Down</option>
                <option value="fade_black">Fade to Black</option>
                <option value="fade_white">Fade to White</option>
              </optgroup>
              <optgroup label="Static">
                <option value="none">None (Static Still)</option>
              </optgroup>
            </select>

            {/* Effect Parameters: Zoom scale & Background */}
            <div className="grid grid-cols-2 gap-3 pt-1">
              <div>
                <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 block mb-1">Zoom Enlarge:</span>
                <select
                  value={effectEnlarge}
                  onChange={(e) => setEffectEnlarge(Number(e.target.value))}
                  className="w-full text-xs bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-lg p-2 text-slate-700 dark:text-zinc-300 outline-none"
                >
                  <option value={1.1}>1.1x Subtle</option>
                  <option value={1.25}>1.25x Normal</option>
                  <option value={1.5}>1.5x Dynamic</option>
                  <option value={1.8}>1.8x Dramatic</option>
                </select>
              </div>

              <div>
                <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 block mb-1">Background:</span>
                <select
                  value={bgStyle}
                  onChange={(e) => setBgStyle(e.target.value as any)}
                  className="w-full text-xs bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-lg p-2 text-slate-700 dark:text-zinc-300 outline-none"
                >
                  <option value="blur">Blurred Ambient (Recommended)</option>
                  <option value="black">Solid Black</option>
                  <option value="slate">Dark Slate</option>
                  <option value="white">Solid White</option>
                  <option value="custom">Custom Color</option>
                </select>
              </div>
            </div>

            {bgStyle === 'custom' && (
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="color"
                  value={customBgColor}
                  onChange={(e) => setCustomBgColor(e.target.value)}
                  className="w-8 h-8 rounded border border-slate-300 cursor-pointer p-0"
                />
                <span className="text-xs font-mono text-slate-600 dark:text-zinc-400">{customBgColor}</span>
              </div>
            )}
          </div>

        </div>

        {/* Right Studio Column (Interactive Canvas Preview & Generated Video Player) */}
        <div className="lg:col-span-7 xl:col-span-8 space-y-4">
          
          <div className="bg-white dark:bg-zinc-950 p-4 sm:p-6 rounded-2xl border border-slate-200 dark:border-zinc-800 shadow-xs space-y-4">
            
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
                <Eye className="h-4 w-4 text-blue-500" />
                Live Video Preview &amp; Output
              </h2>
              <span className="text-xs font-mono bg-slate-100 dark:bg-zinc-900 text-slate-600 dark:text-zinc-400 px-2 py-0.5 rounded">
                {aspectRatio} · {getCanvasDimensions(aspectRatio).width}x{getCanvasDimensions(aspectRatio).height}
              </span>
            </div>

            {/* Canvas or Video Output Container */}
            <div className="relative w-full aspect-video bg-black rounded-xl overflow-hidden flex items-center justify-center border border-slate-800 shadow-inner">
              {generatedVideoUrl ? (
                <video
                  src={generatedVideoUrl}
                  controls
                  autoPlay
                  loop
                  className="w-full h-full object-contain"
                />
              ) : (
                <canvas
                  ref={previewCanvasRef}
                  className="w-full h-full object-contain"
                />
              )}

              {/* Rendering Overlay */}
              {isRendering && (
                <div className="absolute inset-0 bg-slate-950/85 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center text-white space-y-3 z-20">
                  <RefreshCw className="h-8 w-8 text-blue-400 animate-spin" />
                  <div className="space-y-1">
                    <p className="text-sm font-bold">{renderStatusText}</p>
                    <p className="text-xs text-slate-400">Encoding high-definition frames in browser memory...</p>
                  </div>
                  {/* Progress Bar */}
                  <div className="w-full max-w-xs bg-slate-800 h-2.5 rounded-full overflow-hidden border border-slate-700">
                    <div
                      className="bg-gradient-to-r from-blue-500 to-indigo-500 h-full transition-all duration-150"
                      style={{ width: `${renderProgress}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Preview Control Bar */}
            {!generatedVideoUrl && (
              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  disabled={images.length === 0}
                  onClick={() => setIsPreviewPlaying(!isPreviewPlaying)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-all cursor-pointer ${
                    isPreviewPlaying
                      ? 'bg-amber-500 text-white border-amber-600'
                      : 'bg-slate-100 dark:bg-zinc-850 hover:bg-slate-200 dark:hover:bg-zinc-800 text-slate-700 dark:text-zinc-200 border-slate-200 dark:border-zinc-700'
                  }`}
                >
                  {isPreviewPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  <span>{isPreviewPlaying ? 'Pause Motion Preview' : 'Play Live Motion Preview'}</span>
                </button>

                <span className="text-[11px] text-slate-400">
                  {images.length} {images.length === 1 ? 'photo' : 'photos'} loaded
                </span>
              </div>
            )}

            {/* Convert & Action Buttons */}
            <div className="pt-2 border-t border-slate-100 dark:border-zinc-900 flex flex-col sm:flex-row items-center justify-between gap-3">
              {generatedVideoUrl ? (
                <>
                  <div className="text-xs text-slate-600 dark:text-zinc-300">
                    <span className="font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                      <CheckCircle2 className="h-4 w-4" /> Video Rendered Successfully!
                    </span>
                    <span className="text-[11px] text-slate-400 mt-0.5 block">
                      Size: {generatedFileSize} · Duration: {getTotalDuration()}s
                    </span>
                  </div>

                  <div className="flex items-center gap-2 w-full sm:w-auto">
                    <a
                      href={generatedVideoUrl}
                      download={`pdftoolkitpro_${Date.now()}.mp4`}
                      className="flex-1 sm:flex-none flex items-center justify-center gap-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-xs px-5 py-2.5 rounded-xl shadow-md cursor-pointer transition-transform hover:-translate-y-0.5 no-underline"
                    >
                      <Download className="h-4 w-4" />
                      <span>Download Video (.mp4)</span>
                    </a>

                    <button
                      type="button"
                      onClick={() => {
                        setGeneratedVideoUrl(null);
                        setGeneratedVideoBlob(null);
                      }}
                      className="px-3.5 py-2.5 text-xs font-semibold text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800 rounded-xl border border-slate-200 dark:border-zinc-800 transition-colors cursor-pointer"
                    >
                      Edit Options
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="text-xs text-slate-500 dark:text-zinc-400">
                    Click convert to render your MP4 video with animations and background sound.
                  </div>

                  <button
                    type="button"
                    disabled={images.length === 0 || isRendering}
                    onClick={handleGenerateVideo}
                    className="w-full sm:w-auto flex items-center justify-center gap-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-bold text-xs px-6 py-3 rounded-xl shadow-md cursor-pointer transition-all hover:-translate-y-0.5 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
                  >
                    <Film className="h-4 w-4" />
                    <span>Convert to Video (MP4)</span>
                  </button>
                </>
              )}
            </div>

          </div>

          {/* User Guide Card */}
          <div className="bg-slate-50 dark:bg-zinc-900/40 p-4 rounded-2xl border border-slate-200 dark:border-zinc-800 space-y-2 text-xs">
            <h3 className="font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-blue-500" />
              How To Use Image to Video Converter
            </h3>
            <ol className="list-decimal list-inside space-y-1 text-slate-600 dark:text-zinc-400 leading-relaxed">
              <li>Upload one or multiple images (JPG, PNG, WebP, GIF, BMP, TIFF, RAW).</li>
              <li>Optionally select an audio file (MP3, WAV, AAC, M4A) for background music.</li>
              <li>Pick your preferred duration and video aspect ratio (16:9 for YouTube/Desktop, 9:16 for Reels/Shorts).</li>
              <li>Select opening/slide effects like Ken Burns Zoom In/Out, Pan, Rotate, or Fade.</li>
              <li>Click <strong>"Convert to Video"</strong> to generate and download your MP4 video.</li>
            </ol>
          </div>

        </div>

      </div>

    </div>
  );
}

import { useCallback, useEffect, useRef, useState } from 'react';
import { savedPlaybackPreference as readWebPreference } from './narration.js';
import { sitePath } from './site-path.js';
import { getStorage, isMiniTool, loadJson } from './platform.js';

const savedPlaybackPreference = isMiniTool
  ? (key) => getStorage().getItem(key) !== 'false'
  : readWebPreference;

/** One local audio track per volume, sampled by the map clock; no browser speech queues. */
export function useNarration({clock,playing,rate,onNotice,manifestUrl='/audio/timeline-zh.json'}) {
  const audioRef=useRef(null),loadAbort=useRef(null);
  const [manifest,setManifest]=useState(null),[voice,setVoice]=useState(()=>savedPlaybackPreference('shixu-voice'));
  const [sessionBlocked,setSessionBlocked]=useState(false);
  const [captionsVisible,setCaptionsVisible]=useState(()=>savedPlaybackPreference('shixu-captions'));
  const [loading,setLoading]=useState(Boolean(manifestUrl)),[waiting,setWaiting]=useState(false);
  const hasAudioTrack = Boolean(manifestUrl);
  const loadManifest=useCallback(async()=>{
    loadAbort.current?.abort();
    if (audioRef.current) audioRef.current.pause();
    setManifest(null);
    setWaiting(false);
    setSessionBlocked(false);
    if (!manifestUrl) {
      setLoading(false);
      return;
    }
    const abort=new AbortController();loadAbort.current=abort;setLoading(true);
    try {
      const next=await loadJson(manifestUrl,{signal:abort.signal});
      if(next.version!==1||!next.audio||!next.cues?.length)throw Error('配音资料不完整');
      const audioURL=new URL(sitePath(next.audio),window.location.href);
      // Do not reuse a cached pre-fix response that advertised no seekable range.
      audioURL.searchParams.set('delivery','static-v2');
      setManifest({...next,audio:audioURL.href,captions:sitePath(next.captions)});
    }catch(error){
      if(error.name!=='AbortError'){
        setSessionBlocked(true);
        onNotice('配音暂时无法播放，已自动保留字幕，点「配音」可重试。');
      }
    }
    finally{if(!abort.signal.aborted)setLoading(false);}
  },[manifestUrl,onNotice]);
  useEffect(()=>{loadManifest();return()=>loadAbort.current?.abort();},[loadManifest]);
  useEffect(() => {
    try {
      const storage = getStorage();
      if (!isMiniTool) storage?.setItem('shixu-voice', String(voice));
      storage?.setItem('shixu-captions', String(captionsVisible));
    } catch {}
  }, [voice, captionsVisible]);
  const fail=useCallback(()=>{
    setSessionBlocked(true);
    setWaiting(false);
    onNotice('配音暂时无法播放，已自动保留字幕，点「配音」可重试。');
  },[onNotice]);
  const effectiveVoice = hasAudioTrack && voice && !sessionBlocked;
  useEffect(()=>{
    const audio=audioRef.current;if(!audio||!manifest||!hasAudioTrack)return;
    audio.playbackRate=rate;audio.preservesPitch=true;
    if(playing&&effectiveVoice){
      audio.currentTime=clock.current.time;
      audio.play().catch(error=>{if(error.name!=='AbortError')fail();});
    }else{audio.pause();setWaiting(false);}
    return()=>audio.pause();
  },[playing,effectiveVoice,rate,manifest,hasAudioTrack,clock,fail]);
  const syncSeek=useCallback(time=>{if(audioRef.current&&manifest&&hasAudioTrack)audioRef.current.currentTime=time;},[manifest,hasAudioTrack]);
  const retryLoadIfNeeded=useCallback(()=>{
    setSessionBlocked(false);
    onNotice('');
    if(!manifest)loadManifest();
    else if(audioRef.current?.error)audioRef.current.load();
  },[manifest,loadManifest,onNotice]);
  const toggleVoice=()=>{
    if (!hasAudioTrack) {
      onNotice('本篇暂未提供配音，可开启字幕配合观看。');
      return;
    }
    if(sessionBlocked){
      retryLoadIfNeeded();
      setVoice(true);
      return;
    }
    if(!voice) retryLoadIfNeeded();
    setVoice(v=>!v);
  };
  const enableVoice=useCallback(()=>{
    if(!hasAudioTrack)return;
    retryLoadIfNeeded();
    setVoice(true);
  },[hasAudioTrack,retryLoadIfNeeded]);
  return {audioRef,manifest,voice:effectiveVoice,voicePreference:voice,hasAudioTrack,captionsVisible,loading,waiting,fail,syncSeek,toggleVoice,enableVoice,toggleCaptions:()=>setCaptionsVisible(v=>!v),setWaiting};
}

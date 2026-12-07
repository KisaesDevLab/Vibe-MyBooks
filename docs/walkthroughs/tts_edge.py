# Copyright 2026 Kisaes LLC
# Licensed under the PolyForm Small Business License 1.0.0.
# Free for small businesses; see LICENSE for terms.

"""Narration with the Edge neural voice used in the earlier product videos.
   python tts_edge.py lines.json outdir [voice] [ffmpeg]
lines.json: [{"id": "s01", "text": "..."}] -> outdir/s01.wav (22050 Hz mono), via an MP3 from edge-tts.
Note: edge-tts sends the narration text to Microsoft's online speech service."""
import asyncio, json, os, subprocess, sys
import edge_tts

src, out = sys.argv[1], sys.argv[2]
voice = sys.argv[3] if len(sys.argv) > 3 else "en-US-AndrewMultilingualNeural"
ffmpeg = sys.argv[4] if len(sys.argv) > 4 else "ffmpeg"
lines = json.load(open(src, encoding="utf-8"))
os.makedirs(out, exist_ok=True)
sem = asyncio.Semaphore(2)

async def gen(item):
    mp3 = os.path.join(out, item["id"] + ".mp3")
    async with sem:
        for attempt in range(8):
            try:
                await edge_tts.Communicate(item["text"], voice, rate="-4%").save(mp3)
                break
            except Exception as e:
                if attempt == 7: raise
                print(f"  retry {item['id']} ({type(e).__name__})", flush=True)
                await asyncio.sleep(3 * (attempt + 1))
    subprocess.run([ffmpeg, "-y", "-loglevel", "error", "-i", mp3, "-ar", "22050", "-ac", "1",
                    "-c:a", "pcm_s16le", os.path.join(out, item["id"] + ".wav")], check=True)
    os.remove(mp3)

async def main():
    await asyncio.gather(*(gen(i) for i in lines))
    print(f"wrote {len(lines)} clips ({voice})")
asyncio.run(main())

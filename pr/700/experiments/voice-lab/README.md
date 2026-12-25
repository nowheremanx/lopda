# Voice Lab

One page for two questions: which speech-to-text services answer a web page directly, and whether the microphone,
the 16 kHz WAV and the pause timing are right on a real phone. Not part of the handheld; no app uses it.

```sh
python3 -m http.server 8086      # from the repo root
# http://localhost:8086/experiments/voice-lab/      a phone needs https: see ../acoustic-lab/README.md
```

1. **No key**: sends half a second of silence with a made-up key. A readable 401 means the browser lets the page
   call that service. No answer is not proof of a block: a service may leave the cross-origin header off its errors.
2. **Record**: up to 60 s in memory only, with the length, the wait before the first word and every pause of 0.6 s or more.
3. **Your own key**: goes only to the service chosen, is not stored, and is gone on reload.

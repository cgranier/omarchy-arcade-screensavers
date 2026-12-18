import QtQuick
import QtMultimedia

// Native QtMultimedia 8-bit chiptune soundtrack + ultra-low-latency SFX host.
// Stays completely silent in idle Attract Mode and kicks in automatically on
// Drop-In ("PLAYER 1 JOINED!") or --play mode. Press M anytime to mute/unmute.
Item {
  id: audioRoot
  visible: false

  property string bgmTrack: "bgm_hypr_blocks.ogg"
  property bool activePlaying: false
  property bool muted: false
  property real bgmVolume: 0.42
  property real sfxVolume: 0.65

  readonly property bool shouldPlayBgm: activePlaying && !muted

  onShouldPlayBgmChanged: {
    if (shouldPlayBgm) bgmPlayer.play()
    else bgmPlayer.pause()
  }

  onBgmTrackChanged: {
    if (shouldPlayBgm) Qt.callLater(function() { bgmPlayer.play() })
  }

  function stopAll() {
    bgmPlayer.stop()
  }

  function toggleMute() {
    muted = !muted
    return !muted
  }

  function playSfx(name) {
    if (!activePlaying || muted) return
    switch (name) {
      // Hypr-Blocks SFX
      case "move":       sfxMove.play(); break
      case "rotate":     sfxRotate.play(); break
      case "hold":       sfxHold.play(); break
      case "drop":       sfxDrop.play(); break
      case "lock":       sfxLock.play(); break
      case "clear1":     sfxClear1.play(); break
      case "clear2":     sfxClear2.play(); break
      case "clear3":     sfxClear3.play(); break
      case "tetris":     sfxTetris.play(); break
      case "tspin":      sfxTspin.play(); break
      case "levelup":    sfxLevelup.play(); break
      case "dropin":     sfxDropin.play(); break
      case "gameover":   sfxGameover.play(); break
      // Platformer SFX
      case "jump":       sfxJump.play(); break
      case "doublejump": sfxDoublejump.play(); break
      case "swim":       sfxSwim.play(); break
      case "dash":       sfxDash.play(); break
      case "spring":     sfxSpring.play(); break
      case "pkg":        sfxPkg.play(); break
      case "stomp":      sfxStomp.play(); break
      case "clock":      sfxClock.play(); break
      case "bosshit":    sfxBosshit.play(); break
      case "bossko":     sfxBossko.play(); break
      case "victory":    sfxVictory.play(); break
      case "hurt":       sfxHurt.play(); break
    }
  }

  MediaPlayer {
    id: bgmPlayer
    source: Qt.resolvedUrl("audio/" + audioRoot.bgmTrack)
    loops: MediaPlayer.Infinite
    audioOutput: AudioOutput {
      volume: audioRoot.muted ? 0.0 : audioRoot.bgmVolume
    }
  }

  // Hypr-Blocks SFX
  SoundEffect { id: sfxMove;       source: Qt.resolvedUrl("audio/sfx/move.wav");       volume: audioRoot.sfxVolume * 0.65 }
  SoundEffect { id: sfxRotate;     source: Qt.resolvedUrl("audio/sfx/rotate.wav");     volume: audioRoot.sfxVolume * 0.78 }
  SoundEffect { id: sfxHold;       source: Qt.resolvedUrl("audio/sfx/hold.wav");       volume: audioRoot.sfxVolume * 0.85 }
  SoundEffect { id: sfxDrop;       source: Qt.resolvedUrl("audio/sfx/drop.wav");       volume: audioRoot.sfxVolume * 0.90 }
  SoundEffect { id: sfxLock;       source: Qt.resolvedUrl("audio/sfx/lock.wav");       volume: audioRoot.sfxVolume * 0.60 }
  SoundEffect { id: sfxClear1;     source: Qt.resolvedUrl("audio/sfx/clear1.wav");     volume: audioRoot.sfxVolume }
  SoundEffect { id: sfxClear2;     source: Qt.resolvedUrl("audio/sfx/clear2.wav");     volume: audioRoot.sfxVolume }
  SoundEffect { id: sfxClear3;     source: Qt.resolvedUrl("audio/sfx/clear3.wav");     volume: audioRoot.sfxVolume }
  SoundEffect { id: sfxTetris;     source: Qt.resolvedUrl("audio/sfx/tetris.wav");     volume: audioRoot.sfxVolume }
  SoundEffect { id: sfxTspin;      source: Qt.resolvedUrl("audio/sfx/tspin.wav");      volume: audioRoot.sfxVolume }
  SoundEffect { id: sfxLevelup;    source: Qt.resolvedUrl("audio/sfx/levelup.wav");    volume: audioRoot.sfxVolume }
  SoundEffect { id: sfxDropin;     source: Qt.resolvedUrl("audio/sfx/dropin.wav");     volume: audioRoot.sfxVolume }
  SoundEffect { id: sfxGameover;   source: Qt.resolvedUrl("audio/sfx/gameover.wav");   volume: audioRoot.sfxVolume }

  // Platformer SFX
  SoundEffect { id: sfxJump;       source: Qt.resolvedUrl("audio/sfx/jump.wav");       volume: audioRoot.sfxVolume * 0.85 }
  SoundEffect { id: sfxDoublejump; source: Qt.resolvedUrl("audio/sfx/doublejump.wav"); volume: audioRoot.sfxVolume * 0.85 }
  SoundEffect { id: sfxSwim;       source: Qt.resolvedUrl("audio/sfx/swim.wav");       volume: audioRoot.sfxVolume * 0.80 }
  SoundEffect { id: sfxDash;       source: Qt.resolvedUrl("audio/sfx/dash.wav");       volume: audioRoot.sfxVolume * 0.85 }
  SoundEffect { id: sfxSpring;     source: Qt.resolvedUrl("audio/sfx/spring.wav");     volume: audioRoot.sfxVolume }
  SoundEffect { id: sfxPkg;        source: Qt.resolvedUrl("audio/sfx/pkg.wav");        volume: audioRoot.sfxVolume * 0.78 }
  SoundEffect { id: sfxStomp;      source: Qt.resolvedUrl("audio/sfx/stomp.wav");      volume: audioRoot.sfxVolume }
  SoundEffect { id: sfxClock;      source: Qt.resolvedUrl("audio/sfx/clock.wav");      volume: audioRoot.sfxVolume * 0.88 }
  SoundEffect { id: sfxBosshit;    source: Qt.resolvedUrl("audio/sfx/bosshit.wav");    volume: audioRoot.sfxVolume }
  SoundEffect { id: sfxBossko;     source: Qt.resolvedUrl("audio/sfx/bossko.wav");     volume: audioRoot.sfxVolume }
  SoundEffect { id: sfxVictory;    source: Qt.resolvedUrl("audio/sfx/victory.wav");    volume: audioRoot.sfxVolume }
  SoundEffect { id: sfxHurt;       source: Qt.resolvedUrl("audio/sfx/hurt.wav");       volume: audioRoot.sfxVolume * 0.90 }
}

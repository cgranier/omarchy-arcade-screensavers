import QtQuick
import "../../shared" as Shared
import "engine/game.js" as Racer

Shared.ArcadeCanvas {
  bgmTrack: "bgm_synth.ogg"

  engine: ({
    createGame: Racer.createGame,
    stepGame: Racer.stepGame,
    renderGame: Racer.renderGame,
    setInput: Racer.setInput,
    setPointer: Racer.setPointer,
    clearInputs: Racer.clearInputs,
    triggerDropIn: Racer.triggerDropIn,
    toggleManualMode: Racer.toggleManualMode,
    restartGame: Racer.restartGame,
    nextStage: Racer.nextStage,
    generateRandom: Racer.generateRandom,
    jumpToStage: Racer.jumpToStage,
    setThemeName: Racer.setThemeName,
    loadSavedScores: Racer.loadSavedScores
  })
}

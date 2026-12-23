import QtQuick
import "../../shared" as Shared
import "engine/game.js" as Drift

Shared.ArcadeCanvas {
  bgmTrack: "bgm_synth.ogg"

  engine: ({
    createGame: Drift.createGame,
    stepGame: Drift.stepGame,
    renderGame: Drift.renderGame,
    setInput: Drift.setInput,
    setPointer: Drift.setPointer,
    clearInputs: Drift.clearInputs,
    triggerDropIn: Drift.triggerDropIn,
    toggleManualMode: Drift.toggleManualMode,
    restartGame: Drift.restartGame,
    nextStage: Drift.nextStage,
    generateRandom: Drift.generateRandom,
    jumpToStage: Drift.jumpToStage,
    setThemeName: Drift.setThemeName,
    loadSavedScores: Drift.loadSavedScores
  })
}

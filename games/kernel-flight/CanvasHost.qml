import QtQuick
import "../../shared" as Shared
import "engine/game.js" as Flight

Shared.ArcadeCanvas {
  bgmTrack: "bgm_synth.ogg"

  engine: ({
    createGame: Flight.createGame,
    stepGame: Flight.stepGame,
    renderGame: Flight.renderGame,
    setInput: Flight.setInput,
    setPointer: Flight.setPointer,
    clearInputs: Flight.clearInputs,
    triggerDropIn: Flight.triggerDropIn,
    toggleManualMode: Flight.toggleManualMode,
    restartGame: Flight.restartGame,
    nextStage: Flight.nextStage,
    generateRandom: Flight.generateRandom,
    jumpToStage: Flight.jumpToStage,
    setThemeName: Flight.setThemeName,
    loadSavedScores: Flight.loadSavedScores
  })
}

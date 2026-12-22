import QtQuick
import "../../shared" as Shared
import "engine/game.js" as Defenders

Shared.ArcadeCanvas {
  bgmTrack: "bgm_arcade.ogg"

  engine: ({
    createGame: Defenders.createGame,
    stepGame: Defenders.stepGame,
    renderGame: Defenders.renderGame,
    setInput: Defenders.setInput,
    setPointer: Defenders.setPointer,
    clearInputs: Defenders.clearInputs,
    triggerDropIn: Defenders.triggerDropIn,
    toggleManualMode: Defenders.toggleManualMode,
    restartGame: Defenders.restartGame,
    nextStage: Defenders.nextStage,
    generateRandom: Defenders.generateRandom,
    jumpToStage: Defenders.jumpToStage,
    setThemeName: Defenders.setThemeName,
    loadSavedScores: Defenders.loadSavedScores
  })
}

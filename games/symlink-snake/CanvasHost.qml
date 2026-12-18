import QtQuick
import "../../shared" as Shared
import "engine/game.js" as Snake

Shared.ArcadeCanvas {
  bgmTrack: "bgm_hypr_blocks.ogg"

  engine: ({
    createGame: Snake.createGame,
    stepGame: Snake.stepGame,
    renderGame: Snake.renderGame,
    setInput: Snake.setInput,
    clearInputs: Snake.clearInputs,
    triggerDropIn: Snake.triggerDropIn,
    toggleManualMode: Snake.toggleManualMode,
    restartGame: Snake.restartGame,
    nextStage: Snake.nextStage,
    generateRandom: Snake.generateRandom,
    jumpToStage: Snake.jumpToStage,
    setThemeName: Snake.setThemeName,
    loadSavedScores: Snake.loadSavedScores
  })
}

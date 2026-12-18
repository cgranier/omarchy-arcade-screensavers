import QtQuick
import "../../shared" as Shared
import "engine/game.js" as HyprBlocks

Shared.ArcadeCanvas {
  engine: ({
    createGame: HyprBlocks.createGame,
    stepGame: HyprBlocks.stepGame,
    renderGame: HyprBlocks.renderGame,
    setInput: HyprBlocks.setInput,
    clearInputs: HyprBlocks.clearInputs,
    triggerDropIn: HyprBlocks.triggerDropIn,
    toggleManualMode: HyprBlocks.toggleManualMode,
    restartGame: HyprBlocks.restartGame,
    nextStage: HyprBlocks.nextStage,
    generateRandom: HyprBlocks.generateRandom,
    jumpToStage: HyprBlocks.jumpToStage,
    setThemeName: HyprBlocks.setThemeName,
    loadSavedScores: HyprBlocks.loadSavedScores
  })
}

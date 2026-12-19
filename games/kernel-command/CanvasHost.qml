import QtQuick
import "../../shared" as Shared
import "engine/game.js" as KernelCmd

Shared.ArcadeCanvas {
  bgmTrack: "bgm_arcade.ogg"

  engine: ({
    createGame: KernelCmd.createGame,
    stepGame: KernelCmd.stepGame,
    renderGame: KernelCmd.renderGame,
    setInput: KernelCmd.setInput,
    setPointer: KernelCmd.setPointer,
    clearInputs: KernelCmd.clearInputs,
    triggerDropIn: KernelCmd.triggerDropIn,
    toggleManualMode: KernelCmd.toggleManualMode,
    restartGame: KernelCmd.restartGame,
    nextStage: KernelCmd.nextStage,
    generateRandom: KernelCmd.generateRandom,
    jumpToStage: KernelCmd.jumpToStage,
    setThemeName: KernelCmd.setThemeName,
    loadSavedScores: KernelCmd.loadSavedScores
  })
}

import QtQuick
import "../../shared" as Shared
import "engine/game.js" as SiliconRaid

Shared.ArcadeCanvas {
  bgmTrack: "bgm_synth.ogg"

  engine: ({
    createGame: SiliconRaid.createGame,
    stepGame: SiliconRaid.stepGame,
    renderGame: SiliconRaid.renderGame,
    setInput: SiliconRaid.setInput,
    setPointer: SiliconRaid.setPointer,
    clearInputs: SiliconRaid.clearInputs,
    triggerDropIn: SiliconRaid.triggerDropIn,
    toggleManualMode: SiliconRaid.toggleManualMode,
    restartGame: SiliconRaid.restartGame,
    nextStage: SiliconRaid.nextStage,
    generateRandom: SiliconRaid.generateRandom,
    jumpToStage: SiliconRaid.jumpToStage,
    setThemeName: SiliconRaid.setThemeName,
    loadSavedScores: SiliconRaid.loadSavedScores
  })
}

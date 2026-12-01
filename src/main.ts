import { acquireLock } from "./lock";
import { appFolder, isTranslocated, TRANSLOCATED_MESSAGE } from "./locate";
import { hideOwnConsoleWindow, logLine, showAlert, writeLog } from "./platform";
import { runSettingsWindow } from "./window";
import { version as APP_VERSION } from "../package.json";

const TITLE = "Personal File Map";

/**
 * Double-click → the settings window opens with config.local.json's settings (or the defaults, plus every
 * bill found in the folder). The config and the PDF are only written when the user clicks Generate.
 * The app quits when the window is closed. One copy per folder: launching it again while it's open only
 * says so.
 */
async function main(): Promise<void> {
  console.log(`${TITLE}\n`);
  process.on("uncaughtException", (err) => logLine(`UNCAUGHT EXCEPTION\n${err instanceof Error ? err.stack : String(err)}`));
  process.on("unhandledRejection", (err) => logLine(`UNHANDLED REJECTION\n${err instanceof Error ? err.stack : String(err)}`));
  process.on("exit", (code) => logLine(`EXIT code ${code}`));
  logLine(`START v${APP_VERSION} · ${process.platform}/${process.arch} · node ${process.version} · ${process.execPath}`);
  // config.local.json sits next to the app; its "folder" says where the bills are ("./" = right here).
  const appDir = process.env.BILLS_DIR || appFolder(); // BILLS_DIR: testing override for the app's folder
  logLine(`Folder: ${appDir}`);
  if (isTranslocated(appDir)) throw new Error(TRANSLOCATED_MESSAGE);
  if ((process as { pkg?: unknown }).pkg) hideOwnConsoleWindow(); // Windows only; the window is the UI now

  const lock = await acquireLock(appDir);
  if (!lock) {
    logLine("Another copy is already open for this folder; quitting.");
    return showAlert(TITLE, `${TITLE} is already open. Switch to its window to carry on.`);
  }
  try {
    await runSettingsWindow({
      appDir,
      title: TITLE,
      today: () => (process.env.BILLS_TODAY ? new Date(`${process.env.BILLS_TODAY}T12:00:00`) : new Date()),
      noWindow: Boolean(process.env.BILLS_NO_WINDOW),
      noOpen: Boolean(process.env.BILLS_NO_OPEN),
      lock,
    });
  } finally {
    lock.release();
  }
}

main().catch(async (err: unknown) => {
  const message = err instanceof Error ? err.message : String(err);
  logLine(`FATAL\n${err instanceof Error ? err.stack : message}`);
  await writeLog(`ERROR ${new Date().toISOString()}\n${err instanceof Error ? err.stack : message}\n`);
  await showAlert(TITLE, message, "error");
  process.exitCode = 1;
});

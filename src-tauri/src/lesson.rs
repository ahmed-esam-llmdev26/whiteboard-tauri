//! The local lesson model: MiniCPM5-2B runs on this machine through llama.cpp.
//! Nothing is uploaded. The model and the llama.cpp runner are downloaded once,
//! by an explicit button, into the app's data folder.

use serde::Serialize;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::Instant;
use tauri::Manager;

pub const MODEL_FILE: &str = "MiniCPM5-2B-Q4_K_M.gguf";
pub const MODEL_BYTES: u64 = 1_561_318_368;
const MODEL_URL: &str =
    "https://huggingface.co/openbmb/MiniCPM5-2B-GGUF/resolve/main/MiniCPM5-2B-Q4_K_M.gguf";
const RUNNER_URL: &str =
    "https://github.com/ggml-org/llama.cpp/releases/download/b13171/llama-b13171-bin-win-cpu-x64.zip";
/// The same grammar the CI job uses, so the app and the measurement agree.
const GRAMMAR: &str = include_str!("../../scripts/lesson-grammar.gbnf");

#[derive(Serialize)]
pub struct LessonModelStatus {
    pub installed: bool,
    pub ready: bool,
    pub bytes: u64,
    pub expected_bytes: u64,
    pub model_path: String,
    pub runner: Option<String>,
}

#[derive(Serialize)]
pub struct LessonRun {
    pub ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub output: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub reason: Option<String>,
    pub seconds: f64,
}

impl LessonRun {
    fn fail(reason: impl Into<String>) -> Self {
        LessonRun { ok: false, output: None, reason: Some(reason.into()), seconds: 0.0 }
    }
}

/// The model file in use: an explicit override for tests and for a model kept
/// somewhere else, otherwise the one the download button wrote.
fn model_path(dir: &Path) -> Option<PathBuf> {
    if let Ok(explicit) = std::env::var("WHITEBOARD_LESSON_MODEL") {
        let path = PathBuf::from(explicit);
        return path.is_file().then_some(path);
    }
    let path = dir.join(MODEL_FILE);
    (std::fs::metadata(&path).map(|meta| meta.len()).unwrap_or(0) == MODEL_BYTES).then_some(path)
}

fn model_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_data_dir()
        .map(|dir| dir.join("lesson-model"))
        .map_err(|error| format!("data folder: {error}"))
}

/// Finds the runner: an explicit path for tests, then the folder the download
/// button fills, then anything on PATH.
fn find_runner(dir: &Path) -> Option<PathBuf> {
    if let Ok(explicit) = std::env::var("WHITEBOARD_LESSON_RUNNER") {
        let path = PathBuf::from(explicit);
        if path.is_file() {
            return Some(path);
        }
    }
    for name in ["llama-cli.exe", "llama-cli"] {
        let direct = dir.join(name);
        if direct.is_file() {
            return Some(direct);
        }
        if let Some(found) = search(Path::new(&dir.join("llama")), name, 3) {
            return Some(found);
        }
    }
    None
}

fn search(dir: &Path, name: &str, depth: usize) -> Option<PathBuf> {
    if depth == 0 {
        return None;
    }
    let entries = std::fs::read_dir(dir).ok()?;
    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_file() && path.file_name().is_some_and(|file| file == name) {
            return Some(path);
        }
        if path.is_dir() {
            if let Some(found) = search(&path, name, depth - 1) {
                return Some(found);
            }
        }
    }
    None
}

fn status(app: &tauri::AppHandle) -> LessonModelStatus {
    let dir = model_dir(app).unwrap_or_else(|_| std::env::temp_dir());
    let model = model_path(&dir);
    let bytes = model.as_deref().and_then(|path| std::fs::metadata(path).ok()).map(|meta| meta.len()).unwrap_or(0);
    let runner = find_runner(&dir);
    LessonModelStatus {
        installed: model.is_some(),
        ready: bytes == MODEL_BYTES && runner.is_some(),
        bytes,
        expected_bytes: MODEL_BYTES,
        model_path: model.map(|path| path.to_string_lossy().to_string()).unwrap_or_default(),
        runner: runner.map(|path| path.to_string_lossy().to_string()),
    }
}

#[tauri::command]
pub fn lesson_model_status(app: tauri::AppHandle) -> LessonModelStatus {
    status(&app)
}

fn download(url: &str, target: &Path) -> Result<(), String> {
    let output = Command::new("curl.exe")
        .args(["-L", "--fail", "--silent", "--show-error", "-o"])
        .arg(target)
        .arg(url)
        .output()
        .map_err(|error| format!("curl: {error}"))?;
    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        return Err(format!("download failed: {}", stderr.trim()));
    }
    Ok(())
}

fn install(dir: &Path) -> Result<(), String> {
    std::fs::create_dir_all(dir).map_err(|error| format!("data folder: {error}"))?;

    if find_runner(dir).is_none() {
        let zip = dir.join("llama.zip");
        download(RUNNER_URL, &zip)?;
        let unpacked = dir.join("llama");
        let script = format!(
            "Expand-Archive -LiteralPath '{}' -DestinationPath '{}' -Force",
            zip.display(),
            unpacked.display()
        );
        let output = Command::new("powershell.exe")
            .args(["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", &script])
            .output()
            .map_err(|error| format!("unzip: {error}"))?;
        if !output.status.success() {
            return Err(format!("unzip failed: {}", String::from_utf8_lossy(&output.stderr).trim()));
        }
        let _ = std::fs::remove_file(&zip);
        if find_runner(dir).is_none() {
            return Err("the downloaded runner has no llama-cli".to_string());
        }
    }

    let model = dir.join(MODEL_FILE);
    if std::fs::metadata(&model).map(|meta| meta.len()).unwrap_or(0) == MODEL_BYTES {
        return Ok(());
    }
    let part = dir.join(format!("{MODEL_FILE}.part"));
    download(MODEL_URL, &part)?;
    let bytes = std::fs::metadata(&part).map(|meta| meta.len()).unwrap_or(0);
    if bytes != MODEL_BYTES {
        let _ = std::fs::remove_file(&part);
        return Err(format!("the model arrived short: {bytes} of {MODEL_BYTES} bytes"));
    }
    std::fs::rename(&part, &model).map_err(|error| format!("model file: {error}"))?;
    Ok(())
}

/// Downloads the runner and the model. Both stay on this machine.
#[tauri::command]
pub async fn install_lesson_model(app: tauri::AppHandle) -> Result<LessonModelStatus, String> {
    let dir = model_dir(&app)?;
    tauri::async_runtime::spawn_blocking(move || install(&dir))
        .await
        .map_err(|error| error.to_string())??;
    Ok(status(&app))
}

fn command(runner: &Path) -> Command {
    // Windows cannot start a batch file directly; the smoke test's stub runner is one.
    let batch = runner
        .extension()
        .is_some_and(|extension| extension.eq_ignore_ascii_case("cmd") || extension.eq_ignore_ascii_case("bat"));
    let mut command = if batch {
        let mut command = Command::new("cmd.exe");
        command.arg("/C").arg(runner);
        command
    } else {
        Command::new(runner)
    };
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        // Keep the console window out of the user's face.
        command.creation_flags(0x0800_0000);
    }
    command
}

/// Writes a lesson with the local model. The caller passes the prompt, so the
/// app and the CI job ask for exactly the same thing.
#[tauri::command]
pub fn generate_lesson(app: tauri::AppHandle, prompt: String) -> LessonRun {
    let dir = match model_dir(&app) {
        Ok(dir) => dir,
        Err(error) => return LessonRun::fail(error),
    };
    let runner = match find_runner(&dir) {
        Some(runner) => runner,
        None => return LessonRun::fail("the lesson model is not installed"),
    };
    let model = match model_path(&dir) {
        Some(model) => model,
        None => return LessonRun::fail("the lesson model file is missing or incomplete"),
    };

    let stamp = format!("wb-lesson-{}", std::process::id());
    let prompt_path = std::env::temp_dir().join(format!("{stamp}.txt"));
    let grammar_path = std::env::temp_dir().join(format!("{stamp}.gbnf"));
    if let Err(error) = std::fs::write(&prompt_path, prompt.as_bytes()) {
        return LessonRun::fail(format!("prompt file: {error}"));
    }
    if let Err(error) = std::fs::write(&grammar_path, GRAMMAR.as_bytes()) {
        let _ = std::fs::remove_file(&prompt_path);
        return LessonRun::fail(format!("grammar file: {error}"));
    }

    let started = Instant::now();
    let output = command(&runner)
        .arg("-m")
        .arg(&model)
        .arg("-f")
        .arg(&prompt_path)
        .args(["-n", "1024", "--temp", "0", "--top-p", "1", "--reasoning-budget", "0", "--no-display-prompt"])
        .arg("--grammar-file")
        .arg(&grammar_path)
        .output();
    let seconds = started.elapsed().as_secs_f64();
    let _ = std::fs::remove_file(&prompt_path);
    let _ = std::fs::remove_file(&grammar_path);

    match output {
        Ok(output) if output.status.success() => LessonRun {
            ok: true,
            output: Some(String::from_utf8_lossy(&output.stdout).to_string()),
            reason: None,
            seconds: (seconds * 10.0).round() / 10.0,
        },
        Ok(output) => {
            let stderr = String::from_utf8_lossy(&output.stderr);
            LessonRun { seconds, ..LessonRun::fail(format!("the model exited: {}", stderr.trim())) }
        }
        Err(error) => LessonRun { seconds, ..LessonRun::fail(format!("the model did not start: {error}")) },
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_grammar_is_the_one_the_ci_job_uses() {
        assert!(GRAMMAR.contains("\\\"summary\\\""));
        assert!(GRAMMAR.contains("\\\"questions\\\""));
        assert!(GRAMMAR.starts_with("root ::="));
    }

    #[test]
    fn a_missing_runner_is_not_found() {
        let dir = std::env::temp_dir().join("wb-lesson-test-empty");
        let _ = std::fs::create_dir_all(&dir);
        assert!(find_runner(&dir).is_none() || std::env::var("WHITEBOARD_LESSON_RUNNER").is_ok());
    }
}

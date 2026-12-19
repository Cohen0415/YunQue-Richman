use crate::{ledger, manage, Db};
use std::{sync::Mutex, time::Duration};
use tauri::{ipc::Channel, AppHandle, Manager, State};
use tauri_plugin_updater::{Update, UpdaterExt};

#[derive(Default)]
pub struct Pending(Mutex<Option<Update>>);

fn installer_url(version: &str) -> String {
    let file = if cfg!(target_os = "macos") {
        "YunQue-Richman-macos-universal.app.tar.gz"
    } else {
        "YunQue-Richman-windows-x64-setup.exe"
    };
    format!("https://github.com/Cohen0415/YunQue-Richman/releases/download/v{version}/{file}")
}

#[tauri::command]
pub async fn check_update(
    app: AppHandle,
    db: State<'_, Db>,
    pending: State<'_, Pending>,
) -> Result<Option<(String, String)>, String> {
    drop(db.lock()?);
    let updater = app
        .updater_builder()
        .timeout(Duration::from_secs(15))
        .build()
        .map_err(|_| "更新配置无效")?;
    let Some(mut update) = updater
        .check()
        .await
        .map_err(|_| "无法获取更新信息，请检查 GitHub 连接或稍后重试。")?
    else {
        return Ok(None);
    };
    if update.download_url.as_str() != installer_url(&update.version) {
        return Err("安装包地址与发布版本不符。".into());
    }
    update.timeout = Some(Duration::from_secs(300));
    let info = (
        update.version.clone(),
        update.body.clone().unwrap_or_default(),
    );
    *pending.0.lock().map_err(|_| "更新状态异常")? = Some(update);
    Ok(Some(info))
}

#[tauri::command]
pub async fn install_update(
    app: AppHandle,
    db: State<'_, Db>,
    pending: State<'_, Pending>,
    version: String,
    progress: Channel<u64>,
) -> Result<(), String> {
    drop(db.lock()?);
    let update = pending
        .0
        .lock()
        .map_err(|_| "更新状态异常")?
        .take()
        .filter(|u| u.version == version)
        .ok_or("请重新检查更新")?;
    let mut received = 0;
    let mut last = 0;
    let bytes = update
        .download(
            |chunk, total| {
                received += chunk as u64;
                if let Some(total) = total.filter(|n| *n > 0) {
                    let percent = (received * 100 / total).min(99);
                    if percent > last {
                        let _ = progress.send(percent);
                        last = percent;
                    }
                }
            },
            || {},
        )
        .await
        .map_err(|_| "下载或签名验证失败，已停止更新，请重新检查。")?;
    let _ = progress.send(100);
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|_| "无法打开备份目录")?
        .join("backups");
    {
        let mut conn = db.lock()?;
        if ledger::read(&conn)
            .map_err(|_| "读取账本失败，已停止更新")?
            .is_some()
        {
            manage::backup(&mut conn, &dir, "create")
                .map_err(|_| "备份失败，已停止更新，请检查磁盘空间和目录权限。")?;
        }
    }
    update
        .install(bytes)
        .map_err(|_| "无法安装更新，请重新下载安装包。".to_string())?;
    #[cfg(target_os = "macos")]
    app.request_restart();
    Ok(())
}

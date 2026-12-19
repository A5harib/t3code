' Runs sync-custom-ui.mjs hidden. Started by the "T3 custom UI sync" scheduled task.
Set fso = CreateObject("Scripting.FileSystemObject")
Set shell = CreateObject("WScript.Shell")
scriptDir = fso.GetParentFolderName(WScript.ScriptFullName)
shell.Run "node """ & fso.BuildPath(scriptDir, "sync-custom-ui.mjs") & """", 0, False

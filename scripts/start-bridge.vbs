Set fso = CreateObject("Scripting.FileSystemObject")
Set shell = CreateObject("WScript.Shell")
scriptDir = fso.GetParentFolderName(WScript.ScriptFullName)
bridgePath = fso.BuildPath(scriptDir, "custom-ui-bridge.mjs")
shell.Run "node """ & bridgePath & """", 0, False

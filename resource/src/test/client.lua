--[[
    Test command: /ox_test

    Shows every notify type, both progress styles and a textUI.
    The textUI is hidden after 10 seconds at most.
]]

local TEXTUI_MAX_MS = 10000

RegisterCommand('ox_test', function()
    CreateThread(function()
        -- Notify: one per type
        lib.notify({ title = 'Inform', description = 'This is an inform notification', type = 'inform' })
        lib.notify({ title = 'Success', description = 'This is a success notification', type = 'success' })
        lib.notify({ title = 'Warning', description = 'This is a warning notification', type = 'warning' })
        lib.notify({ title = 'Error', description = 'This is an error notification', type = 'error' })

        -- TextUI: shown now, force-hidden at the 10 second mark
        local startedAt = GetGameTimer()
        lib.showTextUI('**[E]** ox_test textUI', { icon = 'hand' })

        -- Progress: bar, then circle (each 2 seconds, cancellable)
        lib.progressBar({ label = 'Progress bar test', duration = 2000, canCancel = true })
        lib.progressCircle({ duration = 2000, position = 'middle', canCancel = true })

        lib.notify({ title = 'ox_test', description = 'Progress tests finished', type = 'success' })

        -- Wait out the rest of the 10 seconds, then force the textUI closed
        local remaining = TEXTUI_MAX_MS - (GetGameTimer() - startedAt)
        if remaining > 0 then Wait(remaining) end
        lib.hideTextUI()
        SendNUIMessage({ action = 'textUiHide' })
    end)
end, false)

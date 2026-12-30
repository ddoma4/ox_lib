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

        -- TextUI: hidden after 10 seconds at most
        lib.showTextUI('**[E]** ox_test textUI', { icon = 'hand' })
        SetTimeout(TEXTUI_MAX_MS, function()
            if lib.isTextUIOpen() then
                lib.hideTextUI()
            end
        end)

        -- Progress: bar, then circle (each 2 seconds, cancellable)
        lib.progressBar({ label = 'Progress bar test', duration = 2000, canCancel = true })
        lib.progressCircle({ duration = 2000, position = 'middle', canCancel = true })

        lib.notify({ title = 'ox_test', description = 'Progress tests finished', type = 'success' })
    end)
end, false)

--[[
    https://github.com/ddoma4/ox_lib

    This file is licensed under LGPL-3.0 or higher <https://www.gnu.org/licenses/lgpl-3.0.en.html>
]]

local active = false
local reports = {}
local callbacks = {}
local MAX_CALLBACKS = 20

AddEventHandler('ox_lib:debugReport', function(resource, report)
    if active then reports[resource] = report end
end)

AddEventHandler('ox_lib:debugCallback', function(resource, name, duration)
    if not active then return end

    table.insert(callbacks, 1, { resource = resource, name = name, duration = duration })
    callbacks[MAX_CALLBACKS + 1] = nil
end)

local function collect(last)
    table.wipe(reports)
    -- Every resource that uses lib.points answers this straight away.
    TriggerEvent('ox_lib:debugCollect')

    local points, nearby, memory, closest = 0, 0, 0, nil
    local resources = {}

    for resource, report in pairs(reports) do
        points += report.points
        nearby += report.nearby
        memory += report.memory
        if report.closest and (not closest or report.closest < closest) then closest = report.closest end
        resources[#resources + 1] = { name = resource, points = report.points, memory = report.memory }
    end

    table.sort(resources, function(a, b) return a.name < b.name end)

    local stats = { sent = nuiStats.sent, received = nuiStats.received, bytes = nuiStats.bytes }

    SendNUIMessage({
        action = 'debugStats',
        data = {
            points = points,
            nearby = nearby,
            closest = closest,
            memory = memory,
            resources = resources,
            callbacks = callbacks,
            fps = math.floor(1 / GetFrameTime() + 0.5),
            nui = {
                sent = stats.sent - last.sent,
                received = stats.received - last.received,
                bytes = stats.bytes - last.bytes,
            }
        }
    })

    return stats
end

---Shows or hides the debug overlay.
---@param state? boolean Toggles when left out.
function lib.debug(state)
    if state == nil then state = not active end
    if state == active then return end

    active = state
    TriggerEvent('ox_lib:debug', state)

    if not state then
        table.wipe(callbacks)
        return SendNUIMessage({ action = 'debugStats', data = false })
    end

    CreateThread(function()
        local last = { sent = nuiStats.sent, received = nuiStats.received, bytes = nuiStats.bytes }

        while active do
            last = collect(last)
            Wait(1000)
        end
    end)
end

RegisterCommand('ox_debug', function() lib.debug() end)

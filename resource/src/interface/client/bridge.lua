--[[
    https://github.com/ddoma4/ox_lib

    This file is licensed under LGPL-3.0 or higher <https://www.gnu.org/licenses/lgpl-3.0.en.html>
]]

local seed = GetResourceMetadata(cache.resource, 'ox_seed', 0)
local sendMessage = SendNuiMessage
local registerCallback = RegisterNUICallback

---Traffic counters for the debug overlay.
nuiStats = { sent = 0, received = 0, bytes = 0 }

---Builds made with --obfuscate rename every message and callback. The UI is built with the same seed.
---@param name string
local function alias(name)
    return seed and ('n%x'):format(joaat(seed .. name) & 0xFFFFFFFF) or name
end

---@param message { action: string, data: any }
---@param options? { sort_keys?: boolean }
function SendNUIMessage(message, options)
    local payload = json.encode({ action = alias(message.action), data = message.data }, options)

    nuiStats.sent += 1
    nuiStats.bytes += #payload

    return sendMessage(payload)
end

---@param name string
---@param cb fun(data: any, cb: fun(response: any))
function RegisterNUICallback(name, cb)
    registerCallback(alias(name), function(data, respond)
        nuiStats.received += 1
        cb(data, respond)
    end)
end

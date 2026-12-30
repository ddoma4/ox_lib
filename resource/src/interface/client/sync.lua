--[[
    https://github.com/ddoma4/ox_lib

    This file is licensed under LGPL-3.0 or higher <https://www.gnu.org/licenses/lgpl-3.0.en.html>
]]

local synced = {}

---Mirrors a state bag value into the UI. Any text shown by ox_lib can then use it as `{{key}}` or `{{key.field}}`,
---and it updates by itself when the client or the server changes the value.
---@param key string
---@param source? 'global' | 'player' Defaults to 'player'.
function lib.syncState(key, source)
    if synced[key] then return end

    local isGlobal = source == 'global'
    local bag = isGlobal and 'global' or ('player:%s'):format(cache.serverId)
    local state = isGlobal and GlobalState or LocalPlayer.state

    synced[key] = state

    local function send(value)
        SendNUIMessage({ action = 'syncState', data = { key = key, value = value } })
    end

    AddStateBagChangeHandler(key, bag, function(_, _, value) send(value) end)
    send(state[key])
end

---Sets a UI-only value, without a state bag.
---@param key string
---@param value any
function lib.setUiState(key, value)
    SendNUIMessage({ action = 'syncState', data = { key = key, value = value } })
end

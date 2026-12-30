--[[
    https://github.com/ddoma4/ox_lib

    This file is licensed under LGPL-3.0 or higher <https://www.gnu.org/licenses/lgpl-3.0.en.html>
]]

local commands = {}

AddEventHandler('ox_lib:registerCommand', function(resource, suggestion, restricted)
    commands[suggestion.name] = {
        name = suggestion.name,
        help = suggestion.help,
        params = suggestion.params,
        resource = resource,
        restricted = restricted,
    }
end)

AddEventHandler('onResourceStop', function(resource)
    for name, command in pairs(commands) do
        if command.resource == resource then commands[name] = nil end
    end
end)

---Players only see the commands they are allowed to use.
lib.callback.register('ox_lib:getCommands', function(playerId)
    local list = {}

    for name, command in pairs(commands) do
        if not command.restricted or IsPlayerAceAllowed(playerId, ('command.%s'):format(name:sub(2))) then
            list[#list + 1] = command
        end
    end

    table.sort(list, function(a, b) return a.name < b.name end)

    return list
end)

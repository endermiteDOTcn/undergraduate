package gomokuEngine

import std.convert.*

// ==================== 胜负判断 ====================
func checkWin(board: Array<Array<Int64>>, row: Int64, col: Int64, player: Int64): Bool {
    let dirsR: Array<Int64> = [1, 0, 1, 1]
    let dirsC: Array<Int64> = [0, 1, 1, -1]

    var d: Int64 = 0
    while (d < 4) {
        let dx = dirsR[d]
        let dy = dirsC[d]
        var count: Int64 = 1

        var i: Int64 = 1
        while (i <= 4) {
            let r = row + dx * i
            let c = col + dy * i
            if (r < 0 || r >= 15 || c < 0 || c >= 15) {
                break
            }
            if (board[r][c] == player) {
                count += 1
            } else {
                break
            }
            i += 1
        }

        i = 1
        while (i <= 4) {
            let r = row - dx * i
            let c = col - dy * i
            if (r < 0 || r >= 15 || c < 0 || c >= 15) {
                break
            }
            if (board[r][c] == player) {
                count += 1
            } else {
                break
            }
            i += 1
        }

        if (count >= 5) {
            return true
        }
        d += 1
    }

    return false
}

// ==================== AI评估 ====================
func evaluatePosition(board: Array<Array<Int64>>, row: Int64, col: Int64, player: Int64): Int64 {
    if (board[row][col] != 0) {
        return -1000000
    }

    var score: Int64 = 0
    let dirsR: Array<Int64> = [1, 0, 1, 1]
    let dirsC: Array<Int64> = [0, 1, 1, -1]

    var d: Int64 = 0
    while (d < 4) {
        let dx = dirsR[d]
        let dy = dirsC[d]
        var count: Int64 = 0
        var empty: Int64 = 0

        var i: Int64 = 1
        while (i <= 4) {
            let r = row + dx * i
            let c = col + dy * i
            if (r < 0 || r >= 15 || c < 0 || c >= 15) {
                break
            }
            if (board[r][c] == player) {
                count += 1
            } else if (board[r][c] == 0) {
                empty += 1
                break
            } else {
                break
            }
            i += 1
        }

        i = 1
        while (i <= 4) {
            let r = row - dx * i
            let c = col - dy * i
            if (r < 0 || r >= 15 || c < 0 || c >= 15) {
                break
            }
            if (board[r][c] == player) {
                count += 1
            } else if (board[r][c] == 0) {
                empty += 1
                break
            } else {
                break
            }
            i += 1
        }

        if (count >= 4) {
            score += 100000
        } else if (count == 3 && empty >= 1) {
            score += 10000
        } else if (count == 2 && empty >= 2) {
            score += 1000
        } else if (count == 1 && empty >= 2) {
            score += 100
        }
        d += 1
    }

    return score
}

// ==================== AI落子逻辑 ====================
func aiMoveEasy(board: Array<Array<Int64>>): (Int64, Int64) {
    if (board[7][7] == 0) {
        return (7, 7)
    }

    var i: Int64 = 0
    while (i < 15) {
        var j: Int64 = 0
        while (j < 15) {
            if (board[i][j] == 0) {
                var hasNeighbor = false
                var di: Int64 = -1
                while (di <= 1) {
                    var dj: Int64 = -1
                    while (dj <= 1) {
                        let ni = i + di
                        let nj = j + dj
                        if (ni >= 0 && ni < 15 && nj >= 0 && nj < 15 && board[ni][nj] != 0) {
                            hasNeighbor = true
                        }
                        dj += 1
                    }
                    di += 1
                }
                if (hasNeighbor) {
                    return (i, j)
                }
            }
            j += 1
        }
        i += 1
    }

    return (7, 7)
}

func aiMoveMedium(board: Array<Array<Int64>>): (Int64, Int64) {
    var bestRow: Int64 = 7
    var bestCol: Int64 = 7
    var maxScore: Int64 = -1000000

    var i: Int64 = 0
    while (i < 15) {
        var j: Int64 = 0
        while (j < 15) {
            if (board[i][j] == 0) {
                let attackScore = evaluatePosition(board, i, j, 2)
                let defenseScore = evaluatePosition(board, i, j, 1)
                let totalScore = attackScore + defenseScore * 2

                if (totalScore > maxScore) {
                    maxScore = totalScore
                    bestRow = i
                    bestCol = j
                }
            }
            j += 1
        }
        i += 1
    }

    return (bestRow, bestCol)
}

func aiMoveHard(board: Array<Array<Int64>>): (Int64, Int64) {
    var i: Int64 = 0
    while (i < 15) {
        var j: Int64 = 0
        while (j < 15) {
            if (board[i][j] == 0) {
                board[i][j] = 2
                if (checkWin(board, i, j, 2)) {
                    board[i][j] = 0
                    return (i, j)
                }
                board[i][j] = 0
            }
            j += 1
        }
        i += 1
    }

    i = 0
    while (i < 15) {
        var j: Int64 = 0
        while (j < 15) {
            if (board[i][j] == 0) {
                board[i][j] = 1
                if (checkWin(board, i, j, 1)) {
                    board[i][j] = 0
                    return (i, j)
                }
                board[i][j] = 0
            }
            j += 1
        }
        i += 1
    }

    var bestRow: Int64 = 7
    var bestCol: Int64 = 7
    var maxScore: Int64 = -1000000

    i = 0
    while (i < 15) {
        var j: Int64 = 0
        while (j < 15) {
            if (board[i][j] == 0) {
                let attackScore = evaluatePosition(board, i, j, 2)
                let defenseScore = evaluatePosition(board, i, j, 1)
                let totalScore = attackScore * 3 + defenseScore * 2

                if (totalScore > maxScore) {
                    maxScore = totalScore
                    bestRow = i
                    bestCol = j
                }
            }
            j += 1
        }
        i += 1
    }

    return (bestRow, bestCol)
}

// ==================== JSON解析 ====================
func extractInt(json: String, key: String): Int64 {
    let searchKey = "\"" + key + "\":"
    let jsonRunes = json.toRuneArray()
    let keyRunes = searchKey.toRuneArray()

    var idx: Int64 = 0
    var keyStart: Int64 = -1

    while (idx <= Int64(jsonRunes.size) - Int64(keyRunes.size)) {
        var isMatch = true
        var k: Int64 = 0
        while (k < Int64(keyRunes.size)) {
            if (jsonRunes[idx + k] != keyRunes[k]) {
                isMatch = false
                break
            }
            k += 1
        }
        if (isMatch) {
            keyStart = idx + Int64(keyRunes.size)
            break
        }
        idx += 1
    }

    if (keyStart < 0) {
        return -1
    }

    while (keyStart < Int64(jsonRunes.size) && jsonRunes[keyStart] == r' ') {
        keyStart += 1
    }

    var numStr = ""
    var negative = false
    var start = keyStart

    if (start < Int64(jsonRunes.size) && jsonRunes[start] == r'-') {
        negative = true
        start += 1
    }

    var pos = start
    while (pos < Int64(jsonRunes.size)) {
        let ch = jsonRunes[pos]
        if (ch >= r'0' && ch <= r'9') {
            numStr += ch.toString()
        } else {
            break
        }
        pos += 1
    }

    if (numStr.isEmpty()) {
        return -1
    }

    var result = Int64.parse(numStr)
    if (negative) {
        result = -result
    }

    return result
}

func extractBoard(json: String): Array<Array<Int64>> {
    var board = Array<Array<Int64>>(15, {_ => Array<Int64>(15, repeat: 0)})

    let boardKey = "\"board\":"
    let jsonRunes = json.toRuneArray()
    let keyRunes = boardKey.toRuneArray()

    var idx: Int64 = 0
    var boardStart: Int64 = -1

    while (idx <= Int64(jsonRunes.size) - Int64(keyRunes.size)) {
        var isMatch = true
        var k: Int64 = 0
        while (k < Int64(keyRunes.size)) {
            if (jsonRunes[idx + k] != keyRunes[k]) {
                isMatch = false
                break
            }
            k += 1
        }
        if (isMatch) {
            boardStart = idx + Int64(keyRunes.size)
            break
        }
        idx += 1
    }

    if (boardStart < 0) {
        return board
    }

    while (boardStart < Int64(jsonRunes.size) && jsonRunes[boardStart] != r'[') {
        boardStart += 1
    }
    boardStart += 1

    var row: Int64 = 0
    while (row < 15 && boardStart < Int64(jsonRunes.size)) {
        while (boardStart < Int64(jsonRunes.size) && jsonRunes[boardStart] != r'[') {
            boardStart += 1
        }
        boardStart += 1

        var col: Int64 = 0
        var numStr = ""
        while (col < 15 && boardStart < Int64(jsonRunes.size)) {
            let ch = jsonRunes[boardStart]
            if (ch >= r'0' && ch <= r'9') {
                numStr += ch.toString()
            } else if (ch == r',' || ch == r']') {
                if (!numStr.isEmpty()) {
                    board[row][col] = Int64.parse(numStr)
                    col += 1
                    numStr = ""
                }
                if (ch == r']') {
                    break
                }
            }
            boardStart += 1
        }
        row += 1
    }

    return board
}

// ==================== 主函数 ====================
main(args: Array<String>): Int64 {
    if (args.size < 2) {
        println("{\"error\": \"缺少参数\"}")
        return 1
    }

    let action = args[0]
    let jsonData = args[1]

    if (action == "checkWin") {
        let board = extractBoard(jsonData)
        let row = extractInt(jsonData, "row")
        let col = extractInt(jsonData, "col")
        let player = extractInt(jsonData, "player")

        if (row < 0 || col < 0 || player < 0) {
            println("{\"error\": \"参数解析失败\"}")
            return 1
        }

        let win = checkWin(board, row, col, player)
        if (win) {
            println("{\"win\": true}")
        } else {
            println("{\"win\": false}")
        }
        return 0
    }

    if (action == "aiMove") {
        let board = extractBoard(jsonData)
        let difficulty = extractInt(jsonData, "difficulty")

        var resultRow: Int64 = 7
        var resultCol: Int64 = 7

        if (difficulty == 1) {
            let pos = aiMoveEasy(board)
            resultRow = pos[0]
            resultCol = pos[1]
        } else if (difficulty == 2) {
            let pos = aiMoveMedium(board)
            resultRow = pos[0]
            resultCol = pos[1]
        } else {
            let pos = aiMoveHard(board)
            resultRow = pos[0]
            resultCol = pos[1]
        }

        println("{\"row\": " + resultRow.toString() + ", \"col\": " + resultCol.toString() + "}")
        return 0
    }

    println("{\"error\": \"未知操作\"}")
    return 1
}

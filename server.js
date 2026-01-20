const express = require('express');
const app = express();
const http = require('http').createServer(app);
const io = require('socket.io')(http);
const path = require('path');

app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'home.html')));
app.get('/room/:roomId', (req, res) => res.sendFile(path.join(__dirname, 'game.html')));

// 1. If they go to home, serve home.html
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'home.html'));
});

// 2. If they go to a room, serve game.html
app.get('/room/:roomId', (req, res) => {
    res.sendFile(path.join(__dirname, 'game.html'));
});

let allRooms = {};

function checkWinner(board) {
    const lines = [
        [0, 1, 2], [3, 4, 5], [6, 7, 8],
        [0, 3, 6], [1, 4, 7], [2, 5, 8],
        [0, 4, 8], [2, 4, 6]
    ];
    for (let i = 0; i < lines.length; i++) {
        const [a, b, c] = lines[i];
        if (board[a] && board[a] === board[b] && board[a] === board[c]) {
            return board[a];
        }
    }
    return null;
}

io.on('connection', (socket) => {
    socket.on('joinRoom', (roomId) => {
        socket.join(roomId);
        
        if (!allRooms[roomId]) {
            allRooms[roomId] = {
                board: Array(9).fill(null),
                xIsNext: true,
                winner: null,
                players: {} // New: Stores socket.id -> 'X' or 'O'
            };
        }

        const room = allRooms[roomId];
        let role = 'Spectator';

        // Assign Role based on availability
        const currentPlayers = Object.keys(room.players);
        const xTaken = Object.values(room.players).includes('X');
        const oTaken = Object.values(room.players).includes('O');

        if (!xTaken) {
            role = 'X';
            room.players[socket.id] = 'X';
        } else if (!oTaken) {
            role = 'O';
            room.players[socket.id] = 'O';
        }

        // Tell the user their specific role
        socket.emit('assignRole', role);
        
        // Broadcast game state to everyone
        io.to(roomId).emit('updateGame', room);

        socket.on('makeMove', (index) => {
            // 1. Is the game active?
            if (room.winner || room.board[index]) return;

            // 2. Is it THIS player's turn? (CRITICAL CHECK)
            const myRole = room.players[socket.id];
            const currentTurn = room.xIsNext ? 'X' : 'O';
            
            if (myRole !== currentTurn) {
                return; // Stop: Not your turn!
            }

            // 3. Execute Move
            room.board[index] = myRole;
            room.xIsNext = !room.xIsNext;
            room.winner = checkWinner(room.board);

            io.to(roomId).emit('updateGame', room);
        });

        socket.on('disconnect', () => {
            // Optional: Free up the role if they leave
            if (room.players[socket.id]) {
                delete room.players[socket.id];
            }
        });
        
        socket.on('resetGame', () => {
             // Reset board but keep players
             room.board = Array(9).fill(null);
             room.xIsNext = true;
             room.winner = null;
             io.to(roomId).emit('updateGame', room);
        });
    });
});

const PORT = process.env.PORT || 3000; // Use the Cloud's port, or 3000 if local
http.listen(PORT, () => console.log(`Server running on port ${PORT}`));
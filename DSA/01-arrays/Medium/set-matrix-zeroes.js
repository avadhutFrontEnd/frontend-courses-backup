// Set Matrix Zeroes (Medium)
// https://leetcode.com/problems/set-matrix-zeroes/

var setZeroes = function(matrix) {
    let row = matrix.length;
    let col = matrix[0].length;

    const zeroRows = new Set();
    const zeroCols = new Set();


    for (let i = 0; i < row; i++) {
      for (let j = 0; j < col; j++) {
        if (matrix[i][j] === 0) {
          zeroRows.add(i);
          zeroCols.add(j);
        }
      }
    }

    for (let i = 0; i < row; i++) {
      for (let j = 0; j < col; j++) {
        if (zeroRows.has(i)|| zeroCols.has(j)) {
            matrix[i][j] = 0;
        }
      }
    }

    return matrix
};

// Time Complexity: O(m*n)
// Space Complexity: O(1)

// Explanation:
// We use two sets, zeroRows and zeroCols, to store the rows and columns that should be set to zero.
// We iterate through the matrix and add the rows and columns that should be set to zero to the sets.
// We iterate through the matrix again and set the current element to zero if the row or column is in the sets.
// We set the first row to zero if rowZero is true.
// We set the first column to zero if colZero is true.
// We return the matrix.
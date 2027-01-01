// Subarray Sum Equals K (Medium)
// https://leetcode.com/problems/subarray-sum-equals-k/

var subarraySum = function(nums, k) {
  let count = 0;

  for (let i = 0; i < nums.length; i++) {
   let sum = 0;
      for (let j = i; j < nums.length; j++) {
        sum += nums[j];
        if (sum === k) {
          count++;
        }
      }
  }

  return count
};

console.log(subarraySum([1,2,3],3))


// Time complexity : O(n^2)
// Space complexity : O(1)


// Optimized solution:

// var subarraySum = function(nums, k) {
//   let count = 0;
//   let sum = 0;
//   let map = new Map();
//   map.set(0, 1);
//   for (let i = 0; i < nums.length; i++) {
//     sum += nums[i];
//     if (map.has(sum - k)) { 
//       count += map.get(sum - k);
//     }
//     map.set(sum, (map.get(sum) || 0) + 1);
//   }
//   return count;
// };

// console.log(subarraySum([1,2,3],3))

// Time complexity : O(n)
// Space complexity : O(n) 
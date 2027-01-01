// Two Sum (Easy)
// https://leetcode.com/problems/two-sum/


var twoSum = function(nums, target) {
    let map = new Map();

    for (let i = 0; i < nums.length; i++) {
      if (map.has(target - nums[i])) {
        return [map.get(target - nums[i]), i]
      }
      map.set(nums[i], i)
    }
};

// Time Complexity: O(n)
// Space Complexity: O(n)
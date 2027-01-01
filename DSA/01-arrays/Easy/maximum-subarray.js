// Maximum Subarray (Easy)
// https://leetcode.com/problems/maximum-subarray/

var maxSubArray = function(nums) {
    let maxi = nums[0]
    let current = nums[0]

    for(i = 1; i < nums.length; i++){
        current = Math.max(nums[i], current + nums[i])
        maxi = Math.max(current, maxi)
    }

    return maxi
};

// Time Complexity: O(n)
// Space Complexity: O(1)
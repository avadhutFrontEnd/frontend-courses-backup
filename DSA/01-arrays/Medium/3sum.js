// 3Sum (Medium)
// https://leetcode.com/problems/3sum/


var threeSum = function(nums) {
    let set = new Set();
    nums.sort((a,b)=> a - b);

    for (let i = 0; i < nums.length; i++) {
      let left = i + 1, right = nums.length-1;

        if (i > 0 && nums[i] === nums[i - 1]) continue;

      while (left < right) {
        let check = nums[i] + nums[left] + nums[right];

        if (check === 0) {
          set.add([nums[i], nums[left], nums[right]])
                          
                while (left < right && nums[left] === nums[left + 1]) left++;
                while (left < right && nums[right] === nums[right - 1]) right--;
                
                left++;
                right--;

        }else if (check < 0) {
          left++
        }else{
          right--;
        }
      }
    }
    return [...set]
};

// Time Complexity: O(n^2)
// Space Complexity: O(n)

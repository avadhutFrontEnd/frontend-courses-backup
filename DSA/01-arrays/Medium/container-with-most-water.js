// Container With Most Water (Medium)
// https://leetcode.com/problems/container-with-most-water/

var maxArea = function(height) {
    let maxi = 0;
    let left = 0, right = height.length - 1;

    while(left < right){
         maxi = Math.max(maxi, (right - left) * Math.min(height[left], height[right]));

         if(height[left] < height[right]){
            left++;
         }else{
            right--;
         }
    }
    return maxi;
};

// Time Complexity: O(n)
// Space Complexity: O(1)

// Explanation:
// We use two pointers, left and right, to traverse the array.
// We calculate the area between the two pointers and update the maximum area if the current area is greater.
// We move the pointer that points to the shorter height inward.
// We return the maximum area.